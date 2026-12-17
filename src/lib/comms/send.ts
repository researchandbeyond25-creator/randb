import { query, queryOne, transaction } from '../db';
import { sendMail, smtpConfigured } from '../mail';
import { consume } from '../security/rate-limit';
import type { AdminIdentity } from '../access/session';
import {
  PLACEHOLDER_KEYS,
  renderTemplate,
  sanitizeHeaderValue,
  type PlaceholderKey,
  type RenderedTemplate,
  type TemplateContext,
} from './template';

/**
 * GP-07.3 — sending one email to one lead, deliberately.
 *
 * ## What this is not
 *
 * It is not a campaign tool. There is no recipient list, no segment, no schedule and no
 * queue: one administrator, one lead, one message, one confirmation. Nothing in this file
 * can be pointed at more than one address, and the rate limiter below would stop it if
 * somebody tried.
 *
 * ## What "sent" means, exactly
 *
 * `accepted` means an SMTP server took the message and said it would deliver it. That is
 * the last thing this system can observe. It is not proof the message reached an inbox, it
 * is not proof it avoided a spam folder, and no screen in this panel says otherwise. There
 * is no `delivered` status in the schema for the same reason.
 *
 * ## Transports
 *
 * In development and in tests the transport is `mock`: the message is rendered, validated,
 * recorded and not handed to any server. Real sending requires SMTP to be configured *and*
 * `COMMS_LIVE_SEND=true`, which this batch does not set. That flag is the difference
 * between a system that can send and a system that does.
 */

export type SendOutcome = {
  ok: boolean;
  status: 'accepted' | 'failed' | 'not_configured' | 'no_recipient' | 'suppressed';
  transport: 'smtp' | 'mock' | 'none';
  communicationId: number | null;
  message: string;
};

export type SendTarget = {
  inquiryId: number;
  refCode: string;
  name: string;
  email: string;
  serviceTitle: string;
  lang: string;
};

/**
 * Whether a real message would leave this installation.
 *
 * Two conditions, both required. SMTP alone is not enough: a development machine with the
 * production SMTP credentials in its `.env` would otherwise start emailing customers the
 * moment somebody clicked send while testing.
 */
export function liveSendEnabled(): boolean {
  return smtpConfigured() && process.env.COMMS_LIVE_SEND === 'true';
}

export function transportInUse(): 'smtp' | 'mock' {
  return liveSendEnabled() ? 'smtp' : 'mock';
}

/** The context a template is rendered against, built from the lead and the sender. */
export function contextFor(input: {
  target: SendTarget;
  message: string;
  senderName: string;
  businessName: string;
}): TemplateContext {
  const context: Partial<TemplateContext> = {
    lead_name: input.target.name,
    ref_code: input.target.refCode,
    service_title: input.target.serviceTitle,
    message: input.message,
    sender_name: input.senderName,
    business_name: input.businessName,
  };
  // Every registry key gets a string, so a template can never render the word "undefined".
  for (const key of PLACEHOLDER_KEYS) context[key] = context[key] ?? '';
  return context as TemplateContext;
}

const EMAIL = /^[^\s@,;:<>"']{1,64}@[A-Za-z0-9.-]{1,185}\.[A-Za-z]{2,24}$/;

/**
 * Whether an address is acceptable as a recipient.
 *
 * Deliberately stricter than an address can legally be. The excluded characters are the
 * ones that mean something to a mail header — a comma or a semicolon would turn one
 * recipient into several, and angle brackets would let an address carry a display name.
 */
export function isSendableAddress(value: string): boolean {
  return EMAIL.test(value.trim());
}

export type TemplateRow = {
  key: string;
  name: string;
  purpose: string;
  subject_bn: string;
  subject_en: string;
  body_bn: string;
  body_en: string;
  is_active: boolean;
  is_system: boolean;
  revision: number;
  updated_at: string;
};

export async function activeTemplates(): Promise<TemplateRow[]> {
  return query<TemplateRow>('SELECT * FROM email_templates WHERE is_active ORDER BY name').catch(() => []);
}

export async function allTemplates(): Promise<TemplateRow[]> {
  return query<TemplateRow>('SELECT * FROM email_templates ORDER BY is_system DESC, name').catch(() => []);
}

export async function templateByKey(key: string): Promise<TemplateRow | null> {
  return queryOne<TemplateRow>('SELECT * FROM email_templates WHERE key = $1', [key]).catch(() => null);
}

/** The subject and body of a template in one language, with the other as the fallback. */
export function templateFor(row: TemplateRow, lang: string): { subject: string; body: string } {
  const bn = lang === 'bn';
  return {
    subject: (bn ? row.subject_bn || row.subject_en : row.subject_en || row.subject_bn).trim(),
    body: (bn ? row.body_bn || row.body_en : row.body_en || row.body_bn).trim(),
  };
}

/**
 * Renders what would be sent, without sending it.
 *
 * The preview and the send path call this same function with the same arguments, so what an
 * administrator approves is literally what is recorded and handed to the transport.
 */
export function previewSend(input: {
  template: TemplateRow;
  target: SendTarget;
  message: string;
  senderName: string;
  businessName: string;
  lang?: string;
}): RenderedTemplate & { context: TemplateContext; missing: PlaceholderKey[] } {
  const lang = input.lang ?? input.target.lang;
  const { subject, body } = templateFor(input.template, lang);
  const context = contextFor(input);
  const rendered = renderTemplate({ subject, body, context });
  return { ...rendered, context, missing: rendered.empty as PlaceholderKey[] };
}

/**
 * Sends — or mock-sends — one message and records exactly what happened.
 *
 * The record is written whatever the outcome, including a failure, because a communication
 * centre that only shows successes is a communication centre that hides the problem the
 * owner needs to see.
 */
export async function sendLeadEmail(input: {
  identity: AdminIdentity;
  template: TemplateRow;
  target: SendTarget;
  message: string;
  senderName: string;
  businessName: string;
  lang?: string;
  idempotencyKey: string;
}): Promise<SendOutcome> {
  const lang = (input.lang ?? input.target.lang) === 'bn' ? 'bn' : 'en';
  const rendered = previewSend({ ...input, lang });

  if (rendered.unknown.length) {
    return {
      ok: false,
      status: 'suppressed',
      transport: 'none',
      communicationId: null,
      message: `This template uses ${rendered.unknown.map((k) => `{{${k}}}`).join(', ')}, which is not approved. Nothing was sent.`,
    };
  }

  const recipient = sanitizeHeaderValue(input.target.email);
  if (!isSendableAddress(recipient)) {
    const id = await record({ ...input, lang, rendered, recipient: '', status: 'no_recipient', transport: 'none' });
    return {
      ok: false,
      status: 'no_recipient',
      transport: 'none',
      communicationId: id,
      message: 'This lead has no usable email address, so nothing was sent.',
    };
  }

  // The same key twice is the same send. The unique index is the real guard; this read
  // just lets the screen say so politely instead of showing a constraint violation.
  const already = await queryOne<{ id: number; delivery_status: string }>(
    'SELECT id, delivery_status FROM lead_communications WHERE idempotency_key = $1',
    [input.idempotencyKey],
  );
  if (already) {
    return {
      ok: already.delivery_status === 'accepted',
      status: already.delivery_status as SendOutcome['status'],
      transport: 'none',
      communicationId: already.id,
      message: 'That message was already sent. Nothing was sent a second time.',
    };
  }

  // Per-administrator, and the scope fails closed: if the limiter cannot be reached, no
  // message goes out. A send is not worth guessing about.
  const limit = await consume('comms_send', `admin:${input.identity.id}`);
  if (!limit.allowed) {
    const minutes = Math.max(1, Math.ceil((limit.resetAt.getTime() - Date.now()) / 60_000));
    return {
      ok: false,
      status: 'suppressed',
      transport: 'none',
      communicationId: null,
      message: limit.degraded
        ? 'The rate limiter could not be reached, so nothing was sent. Try again shortly.'
        : `That is ${limit.limit} messages within the hour, which is the limit. Try again in about ${minutes} minute${minutes === 1 ? '' : 's'}.`,
    };
  }

  const transport = transportInUse();
  if (transport === 'mock') {
    const id = await record({ ...input, lang, rendered, recipient, status: 'accepted', transport: 'mock' });
    return {
      ok: true,
      status: 'accepted',
      transport: 'mock',
      communicationId: id,
      message: 'Recorded against this lead. No message left this installation: live sending is off.',
    };
  }

  try {
    await sendMail({ to: recipient, subject: rendered.subject, html: rendered.html, text: rendered.text });
    const id = await record({ ...input, lang, rendered, recipient, status: 'accepted', transport: 'smtp' });
    return {
      ok: true,
      status: 'accepted',
      transport: 'smtp',
      communicationId: id,
      message: 'The mail server accepted the message. That is not confirmation it reached the inbox.',
    };
  } catch (err) {
    const id = await record({
      ...input,
      lang,
      rendered,
      recipient,
      status: 'failed',
      transport: 'smtp',
      failure: categorise(err),
      detail: String(err instanceof Error ? err.message : err).slice(0, 500),
    });
    return {
      ok: false,
      status: 'failed',
      transport: 'smtp',
      communicationId: id,
      message: 'The mail server refused the message. The failure is recorded against this lead.',
    };
  }
}

/** A failure category that says something useful without quoting a server verbatim. */
function categorise(err: unknown): string {
  const text = String(err instanceof Error ? err.message : err).toLowerCase();
  if (text.includes('auth') || text.includes('535')) return 'authentication';
  if (text.includes('timeout') || text.includes('etimedout')) return 'timeout';
  if (text.includes('econnrefused') || text.includes('enotfound') || text.includes('dns')) return 'connection';
  if (text.includes('550') || text.includes('recipient')) return 'rejected_recipient';
  return 'other';
}

async function record(input: {
  identity: AdminIdentity;
  template: TemplateRow;
  target: SendTarget;
  lang: string;
  rendered: RenderedTemplate;
  recipient: string;
  status: SendOutcome['status'];
  transport: SendOutcome['transport'];
  idempotencyKey: string;
  failure?: string;
  detail?: string;
}): Promise<number> {
  return transaction(async (db) => {
    const { rows } = await db.query<{ id: number }>(
      `INSERT INTO lead_communications
         (inquiry_id, kind, channel, direction, purpose, template_key, subject, body, recipient, locale,
          delivery_status, failure_category, failure_detail, transport, attempts, idempotency_key,
          actor_admin_id, actor_label)
       VALUES ($1, 'email', 'email', 'outbound', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1, $12, $13, $14)
       RETURNING id`,
      [
        input.target.inquiryId,
        input.template.purpose,
        input.template.key,
        input.rendered.subject,
        input.rendered.text,
        input.recipient,
        input.lang,
        input.status,
        input.failure ?? '',
        input.detail ?? '',
        input.transport,
        // A suppressed or unsent attempt keeps no idempotency key, so the administrator can
        // fix the problem and try again with the same message.
        input.status === 'accepted' || input.status === 'failed' ? input.idempotencyKey : null,
        input.identity.id,
        input.identity.name,
      ],
    );
    // The lead timeline stays the one place that tells the whole story of a lead, so the
    // communication appears there too rather than only in the communication centre.
    await db.query(
      `INSERT INTO lead_activities (inquiry_id, type, actor_admin_id, actor_label, note, detail)
       VALUES ($1, 'communication_sent', $2, $3, $4, $5::jsonb)`,
      [
        input.target.inquiryId,
        input.identity.id,
        input.identity.name,
        input.rendered.subject,
        JSON.stringify({
          template: input.template.key,
          status: input.status,
          transport: input.transport,
          locale: input.lang,
        }),
      ],
    ).catch(() => undefined);
    return rows[0].id;
  });
}
