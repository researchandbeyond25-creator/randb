import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { associateLead, recordLeadEvent } from '@/lib/analytics/record';
import { deliverLeadEvent, leadEventId } from '@/lib/marketing/transport';
import { SESSION_COOKIE as ANALYTICS_SESSION_COOKIE, VISITOR_COOKIE, isUuid } from '@/lib/analytics/visitors';
import { requestConsent } from '@/lib/consent/server';
import { allows } from '@/lib/consent/state';
import { queryOne, transaction } from '@/lib/db';
import { recordActivity } from '@/lib/crm/activity';
import { captureAttribution, sourceDetailFor, sourceFor } from '@/lib/crm/attribution';
import { failureCategory, recordNotification, resolveInterest } from '@/lib/crm/capture';
import { notify } from '@/lib/comms/notifications';
import { intentLabel } from '@/lib/crm/intents';
import { getSettings, localizeSettings } from '@/lib/data';
import { makeRefCode } from '@/lib/format';
import { DEFAULT_LANG, getDict, isLang, type Lang } from '@/lib/i18n';
import { adminNotificationEmail, clientAutoReplyEmail, sendMail, smtpConfigured } from '@/lib/mail';
import { contactEmail } from '@/lib/public-contacts';
import { clientIp } from '@/lib/security/ingress';
import { allow } from '@/lib/security/rate-limit';
import { withDefaults } from '@/lib/settings';
import { checkUploads, discardSavedUploads, maxUploadBytes, publicUploadsEnabled, saveUploads } from '@/lib/uploads';
import { firstErrors, formToObject, makeInquirySchema } from '@/lib/validation';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  // The form sends the page language; the same value also arrives as ?lang= so it is known before the body is read.
  const urlLang = new URL(request.url).searchParams.get('lang');
  let lang: Lang = isLang(urlLang) ? urlLang : DEFAULT_LANG;
  let t = getDict(lang).api;

  if (!(await allow('inquiry', ip))) {
    return NextResponse.json({ ok: false, message: t.throttled }, { status: 429 });
  }

  const uploadsEnabled = publicUploadsEnabled();
  const bodyLimit = 64 * 1024 + (uploadsEnabled ? maxUploadBytes() : 0);
  const tooLarge = () => NextResponse.json({ ok: false, message: t.unreadable }, { status: 413 });
  if (Number(request.headers.get('content-length')) > bodyLimit) return tooLarge();

  let form: FormData;
  try {
    const reader = request.body?.getReader();
    const chunks: Buffer[] = [];
    let size = 0;
    if (reader) {
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > bodyLimit) {
            void reader.cancel().catch(() => {});
            return tooLarge();
          }
          chunks.push(Buffer.from(value));
        }
      } finally {
        reader.releaseLock();
      }
    }
    form = await new Response(new Uint8Array(Buffer.concat(chunks, size)), {
      headers: { 'content-type': request.headers.get('content-type') || '' },
    }).formData();
  } catch {
    return NextResponse.json({ ok: false, message: t.unreadable }, { status: 400 });
  }
  const formLang = form.get('lang');
  if (isLang(formLang)) {
    lang = formLang;
    t = getDict(lang).api;
  }

  // Honeypot: real visitors never fill this hidden field.
  if (String(form.get('website') ?? '').trim() !== '') {
    return NextResponse.json({ ok: true, ref: 'RB-0000-0000' });
  }

  const parsed = makeInquirySchema(lang).safeParse(formToObject(form));
  const attachments = form.getAll('files');
  if (!uploadsEnabled && Array.from(form.values()).some((value) => typeof value !== 'string' && value.size > 0)) {
    return NextResponse.json({ ok: false, message: t.fixFields }, { status: 400 });
  }
  const uploads = checkUploads(attachments, lang);
  const errors = parsed.success ? {} : firstErrors(parsed.error);
  if (!uploads.ok) errors.files = uploads.error;
  if (!parsed.success || !uploads.ok) {
    return NextResponse.json({ ok: false, message: t.fixFields, errors }, { status: 400 });
  }
  const data = parsed.data;

  // Resolve the chosen service (or "other").
  let serviceId: number | null = null;
  let serviceTitle = 'Other / Not sure';
  if (data.service !== 'other') {
    const service = await queryOne<{ id: number; title: string }>(
      'SELECT id, title FROM services WHERE id = $1 AND is_active',
      [Number(data.service) || 0],
    );
    if (!service) {
      return NextResponse.json(
        { ok: false, message: t.fixFields, errors: { service: getDict(lang).validation.service } },
        { status: 400 },
      );
    }
    serviceId = service.id;
    serviceTitle = service.title;
  }

  // ---- GP-05: conversion context and campaign attribution ------------------------
  //
  // The record reference is checked against the database before it is stored, and only a
  // published record resolves (src/lib/crm/capture.ts). An unresolvable reference is
  // dropped rather than refused: the visitor has done nothing wrong, and their enquiry
  // matters more than the label on it.
  const interest = await resolveInterest(data.interest);

  // Attribution is read from the submission URL, which carries the campaign parameters
  // the form forwarded, plus the paths and the referring host. Everything is sanitised
  // and length-capped in captureAttribution; nothing is trusted.
  const submitUrl = new URL(request.url);
  const attribution = captureAttribution({
    params: submitUrl.searchParams,
    referrer: request.headers.get('referer'),
    selfHost: submitUrl.hostname,
    // The page the visitor was on when they submitted. Read from the Referer header
    // rather than from a form field so it cannot be dictated by the submission body;
    // its query string is discarded by cleanPath.
    landingPath: form.get('landing_path')?.toString() ?? null,
    submitPath: request.headers.get('referer'),
  });
  const source = sourceFor(attribution.provenance);
  const sourceDetail = sourceDetailFor(attribution);

  const folder = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}`;
  let refCode: string;
  let inquiryId: number;
  let savedFiles: Awaited<ReturnType<typeof saveUploads>> = [];

  try {
    savedFiles = await saveUploads(folder, uploads.files);
    ({ id: inquiryId, ref: refCode } = await transaction(async (db) => {
      const { rows } = await db.query<{ id: number; created_at: Date }>(
        `INSERT INTO inquiries
           (name, email, phone, contact_method, service_id, service_title, budget_range, deadline, description, ip_address, lang,
            intent, interest_type, interest_id, interest_title, source, source_detail)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
         RETURNING id, created_at`,
        [
          data.name,
          data.email,
          data.phone,
          data.contact_method,
          serviceId,
          serviceTitle,
          data.budget_range,
          data.deadline,
          // The optional timeline box is appended to the requirement rather than given a
          // column of its own: it is one sentence the owner reads with the rest, and a
          // column would mean a migration for a field the form reveals only sometimes.
          data.expected_timeline
            ? `${data.description}\n\nExpected timeline: ${data.expected_timeline}`
            : data.description,
          ip,
          lang,
          data.intent,
          interest?.kind ?? null,
          interest?.id ?? null,
          interest?.title ?? '',
          source,
          sourceDetail,
        ],
      );
      const { id, created_at } = rows[0];
      const ref = makeRefCode(id, new Date(created_at));
      await db.query('UPDATE inquiries SET ref_code = $1 WHERE id = $2', [ref, id]);
      for (const f of savedFiles) {
        await db.query(
          `INSERT INTO inquiry_files (inquiry_id, original_name, stored_name, mime_type, size_bytes)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, f.original_name, f.stored_name, f.mime_type, f.size_bytes],
        );
      }

      // Attribution and the opening timeline entry are written in the same transaction as
      // the lead. A lead whose attribution insert failed would be silently recorded as
      // untracked, and a campaign would look like it produced nothing.
      await db.query(
        `INSERT INTO lead_attribution
           (inquiry_id, utm_source, utm_medium, utm_campaign, utm_content, utm_term,
            referrer_host, landing_path, submit_path, provenance)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          id,
          attribution.utm_source,
          attribution.utm_medium,
          attribution.utm_campaign,
          attribution.utm_content,
          attribution.utm_term,
          attribution.referrer_host,
          attribution.landing_path,
          attribution.submit_path,
          attribution.provenance,
        ],
      );
      await recordActivity(
        {
          inquiryId: id,
          type: 'inquiry_received',
          note: '',
          detail: {
            ref_code: ref,
            intent: data.intent,
            intent_label: intentLabel(data.intent),
            interest: interest ? `${interest.kind}:${interest.id}` : null,
            interest_title: interest?.title ?? '',
            provenance: attribution.provenance,
            utm_campaign: attribution.utm_campaign,
            lang,
          },
          dedupeKey: `capture-${id}`,
          occurredAt: new Date(created_at),
        },
        db,
      );

      return { id, ref };
    }));
  } catch {
    console.error('[inquiry] save failed');
    if (uploads.files.length) await discardSavedUploads(folder, savedFiles).catch(() => {
      console.error('[inquiry] attachment cleanup failed');
    });
    return NextResponse.json({ ok: false, message: t.saveFailed }, { status: 500 });
  }

  /**
   * GP-06.2 — associate the lead with the session that submitted it, if there is one.
   *
   * After the save and outside its transaction, because none of this may affect whether
   * the inquiry was stored. A visitor who refused analytics, or who never answered, has no
   * identifier and gets no association: the lead is recorded as untracked, which is a
   * different statement from "came from nowhere" and is reported as such.
   *
   * The association is only ever made forwards, from the submitting session. Nothing here
   * reaches back over browsing that happened before permission existed.
   */
  /**
   * The shared event id, returned to the browser only when marketing permission is in
   * force. It is a hash, not the inquiry id, and it is what lets the pixel's Lead event and
   * the Conversions API delivery of the same lead deduplicate against each other.
   */
  let sharedLeadEventId: string | null = null;

  try {
    const { state } = await requestConsent();
    if (allows(state, 'analytics')) {
      const jar = await cookies();
      const visitorId = jar.get(VISITOR_COOKIE)?.value;
      const sessionId = jar.get(ANALYTICS_SESSION_COOKIE)?.value;
      if (isUuid(visitorId)) {
        await associateLead({
          inquiryId,
          visitorId,
          sessionId: isUuid(sessionId) ? sessionId : null,
        });
        // Authoritative: the server asserts this, never the browser. Idempotent on the
        // lead id, so a retry cannot inflate the count.
        await recordLeadEvent('lead_created', inquiryId);
      }
    }

    /**
     * GP-06.3 — server-side delivery of the same fact.
     *
     * Outside the association block on purpose: a lead with no analytics association can
     * still have marketing permission, and the Conversions API delivery depends on the
     * marketing permission alone. Bounded to a single attempt here — this is an inquiry
     * response, not a background worker — and in the shipped configuration it returns at
     * the mode gate before any request is built.
     */
    if (allows(state, 'marketing')) {
      sharedLeadEventId = leadEventId('lead_created', inquiryId);
      await deliverLeadEvent('lead_created', inquiryId, state, { maxAttempts: 1, timeoutMs: 2000 });
    }
  } catch {
    // A lead that could not be associated is still a lead. Nothing is reported to the
    // visitor and nothing is retried.
    console.error(`[inquiry] ${refCode} saved; visitor association skipped`);
  }

  // Emails are sent after saving; a mail failure never loses the request.
  const settings = await getSettings().catch(() => withDefaults({}));
  const mailData = {
    ref_code: refCode,
    name: data.name,
    email: data.email,
    phone: data.phone,
    contact_method: data.contact_method,
    service_title: serviceTitle,
    budget_range: data.budget_range,
    deadline: data.deadline,
    description: data.description,
    lang,
    files: savedFiles.map((f) => ({ original_name: f.original_name, size_bytes: f.size_bytes })),
  };
  const siteUrl = (process.env.SITE_URL || '').replace(/\/$/, '');
  const notifyTo = process.env.NOTIFY_EMAIL || contactEmail(settings.contact_email);
  const adminMail = adminNotificationEmail(mailData, `${siteUrl}/admin/inquiries/${inquiryId}`);
  const clientMail = clientAutoReplyEmail(mailData, localizeSettings(settings, lang).responseTime);

  const results = await Promise.allSettled([
    notifyTo ? sendMail({ to: notifyTo, ...adminMail, replyTo: data.email }) : Promise.resolve(),
    sendMail({ to: data.email, ...clientMail, replyTo: notifyTo || undefined }),
  ]);
  // The inquiry is already saved at this point, so a mail problem is logged and never
  // surfaced as a submission failure. Distinguish "SMTP was never configured" from "SMTP
  // is configured but delivery failed" — they need different operator action.
  if (results.some((r) => r.status === 'rejected')) {
    console.error(smtpConfigured()
      ? `[inquiry] ${refCode} saved; email delivery failed, no email sent`
      : `[inquiry] ${refCode} saved; SMTP is not configured, no email sent`);
  }

  // GP-05: record what was attempted and what came back, so the owner can see on the lead
  // whether they were actually notified rather than assuming it.
  //
  // `sendMail` resolves without sending when SMTP is unconfigured outside production, so
  // a fulfilled promise is not on its own evidence of an attempt — the configured check
  // comes first. Nothing here stores a recipient address, a subject or a body.
  const outcomes: { type: 'admin_notification' | 'customer_acknowledgement'; result: PromiseSettledResult<unknown>; hasRecipient: boolean }[] = [
    { type: 'admin_notification', result: results[0], hasRecipient: Boolean(notifyTo) },
    { type: 'customer_acknowledgement', result: results[1], hasRecipient: true },
  ];
  for (const outcome of outcomes) {
    const status = !outcome.hasRecipient
      ? 'no_recipient'
      : !smtpConfigured()
        ? 'not_configured'
        : outcome.result.status === 'fulfilled'
          ? 'sent'
          : 'failed';
    const category = outcome.result.status === 'rejected' ? failureCategory(outcome.result.reason) : '';
    try {
      await recordNotification({ inquiryId, type: outcome.type, status, failureCategory: category });
      await recordActivity({
        inquiryId,
        type: 'notification',
        detail: {
          notification_type: outcome.type,
          status,
          failure_category: category,
        },
        dedupeKey: `capture-${outcome.type}`,
      });
    } catch {
      // The lead is saved and the customer already has their reference. A bookkeeping
      // failure must not turn a successful submission into an error.
      console.error(`[inquiry] ${refCode} saved; notification record failed`);
    }
  }

  // GP-07.3 — the in-app alert. Addressed to the permission rather than to a person, so
  // whoever works leads sees it without anybody maintaining a recipient list, and nobody
  // without that permission sees it at all. It carries the reference and nothing else: no
  // name, no address and no requirement text goes into a notification.
  await notify({
    kind: 'lead_created',
    title: `New enquiry ${refCode}`,
    body: 'Open the lead to see who it is from and what they asked for.',
    link: `/admin/leads/${inquiryId}`,
    resourceType: 'lead',
    resourceId: String(inquiryId),
    requiredPermission: 'leads.view',
    dedupeKey: `lead_created:${inquiryId}`,
  });

  return NextResponse.json({ ok: true, ref: refCode, leadEvent: sharedLeadEventId });
}
