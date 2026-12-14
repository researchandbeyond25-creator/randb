import type { PoolClient } from 'pg';
import type { PageQuery } from '../campaign';
import { query, queryOne } from '../db';
import {
  DEFAULT_INTENT,
  INTEREST_KINDS,
  isIntent,
  parseInterest,
  type IntentValue,
  type InterestKind,
} from './intents';

/**
 * GP-05 — the server side of lead capture.
 *
 * Two jobs: prove that the record a visitor says they are enquiring about really exists
 * and is really published, and record what happened to each notification.
 */

export type ResolvedInterest = { kind: InterestKind; id: number; title: string };

/**
 * Resolves a claimed record reference, or returns null.
 *
 * The reference arrives in a URL, so it is attacker-controlled, and this is the function
 * that decides whether it may be stored. Three rules:
 *
 * 1. **The kind selects the table; the kind is never the table.** A request names one of
 *    four keys, and the key indexes `INTEREST_KINDS`. No part of the request reaches the
 *    SQL text — only the id, as a bound parameter.
 * 2. **Only published records resolve.** An unpublished draft is not visible to the
 *    visitor, so a lead claiming to be about one is either a stale link or someone probing
 *    for record ids. Returning null means the lead is still captured, just without a
 *    reference — never rejected, because the person filling in the form has done nothing
 *    wrong and their enquiry matters more than its label.
 * 3. **The title is snapshotted by the caller.** What resolves here is the title *now*;
 *    the lead stores a copy, so unpublishing the product later does not erase what the
 *    lead was about.
 */
export async function resolveInterest(input: { kind: InterestKind; id: number } | null): Promise<ResolvedInterest | null> {
  if (!input) return null;
  const spec = INTEREST_KINDS[input.kind];
  if (!spec) return null;
  if (!Number.isInteger(input.id) || input.id <= 0) return null;

  const row = await queryOne<{ title: string }>(
    `SELECT ${spec.titleSql} AS title FROM ${spec.table} WHERE id = $1 AND (${spec.publishedSql})`,
    [input.id],
  );
  if (!row) return null;
  return { kind: input.kind, id: input.id, title: (row.title ?? '').slice(0, 300) };
}

export type Conversion = { intent: IntentValue; interest: ResolvedInterest | null };

/**
 * The conversion context a public page was opened with.
 *
 * Called by the page (a server component) so the form receives a resolved, checked
 * context rather than raw query parameters: the browser never decides what a lead is
 * about, and an unresolvable reference has already become `null` by the time any markup
 * mentions it.
 */
export async function resolveConversion(query: PageQuery): Promise<Conversion> {
  const raw = query.intent;
  const value = Array.isArray(raw) ? raw[0] : raw;
  const intent: IntentValue = isIntent(value) ? value : DEFAULT_INTENT;

  const interestRaw = query.interest;
  const parsed = parseInterest(Array.isArray(interestRaw) ? interestRaw[0] : interestRaw);
  const interest = await resolveInterest(parsed);

  // A record reference without a matching intent is still a service enquiry about that
  // record; a bare "product-demo" with no product is still a demo request. Neither
  // corrects the other, because both are the visitor's own choice of call to action.
  return { intent, interest };
}

/** Looks a reference up for the admin panel, published or not, so a lead stays readable. */
export async function describeInterest(
  kind: string | null,
  id: number | null,
): Promise<{ title: string; published: boolean; adminHref: string; publicHref: string | null } | null> {
  if (!kind || !id || !Object.hasOwn(INTEREST_KINDS, kind)) return null;
  const spec = INTEREST_KINDS[kind as InterestKind];
  const row = await queryOne<{ title: string; published: boolean; slug: string | null }>(
    // All four tables carry a `slug`: services gained one in migration 0001, and the
    // GP-04 entities were created with one.
    `SELECT ${spec.titleSql} AS title, (${spec.publishedSql}) AS published, slug
       FROM ${spec.table} WHERE id = $1`,
    [id],
  );
  if (!row) return null;
  return {
    title: row.title ?? '',
    published: Boolean(row.published),
    adminHref: `${spec.adminPath}/${id}`,
    publicHref: row.published && row.slug ? `${spec.publicPath}/${row.slug}` : null,
  };
}

// ---------- notification records ----------

export type NotificationType = 'admin_notification' | 'customer_acknowledgement';
export type NotificationStatus = 'sent' | 'failed' | 'not_configured' | 'no_recipient';

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  admin_notification: 'Owner notification',
  customer_acknowledgement: 'Customer acknowledgement',
};

/**
 * What each status means — and, as importantly, what it does not.
 *
 * `sent` records that the SMTP server accepted the message. That is the last thing this
 * application can observe. It is not proof of inbox delivery, and this system has no bounce
 * handling, no delivery receipts and no read tracking, so it must never be presented as
 * "delivered".
 */
export const NOTIFICATION_STATUS_LABELS: Record<NotificationStatus, string> = {
  sent: 'Accepted by the mail server',
  failed: 'Delivery attempt failed',
  not_configured: 'Not sent — SMTP is not configured',
  no_recipient: 'Not sent — no recipient address configured',
};

export const NOTIFICATION_STATUS_TONE: Record<NotificationStatus, 'success' | 'danger' | 'warning' | 'neutral'> = {
  sent: 'success',
  failed: 'danger',
  not_configured: 'warning',
  no_recipient: 'warning',
};

/**
 * Classifies a mail failure without keeping the message.
 *
 * An SMTP error can quote the recipient address and parts of the message, so the raw text
 * is never stored. What is kept is a category the owner can act on: a credential problem
 * needs different work from a server being unreachable.
 */
export function failureCategory(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code: unknown }).code) : '';
  const command = typeof error === 'object' && error !== null && 'responseCode' in error
    ? Number((error as { responseCode: unknown }).responseCode)
    : 0;
  if (code === 'EAUTH' || command === 535 || command === 534) return 'authentication';
  if (code === 'ECONNECTION' || code === 'ECONNREFUSED' || code === 'EHOSTUNREACH') return 'connection';
  if (code === 'ETIMEDOUT' || code === 'ESOCKET') return 'timeout';
  if (code === 'EENVELOPE' || (command >= 550 && command <= 554)) return 'rejected_recipient';
  if (command >= 400 && command < 500) return 'temporary';
  return 'unknown';
}

/**
 * Records one notification attempt, at most one row per lead and type.
 *
 * `ON CONFLICT ... DO UPDATE` is what makes a retry a retry rather than a duplicate: the
 * attempt counter goes up, the status reflects the latest attempt, and the owner sees one
 * line per notification instead of a list that grows every time a page is refreshed.
 */
export async function recordNotification(
  input: {
    inquiryId: number;
    type: NotificationType;
    status: NotificationStatus;
    failureCategory?: string;
  },
  db?: PoolClient,
): Promise<void> {
  const run = db
    ? (text: string, params: unknown[]) => db.query(text, params)
    : (text: string, params: unknown[]) => query(text, params);
  await run(
    `INSERT INTO lead_notifications (inquiry_id, type, channel, status, failure_category)
     VALUES ($1, $2, 'email', $3, $4)
     ON CONFLICT (inquiry_id, type) DO UPDATE
       SET status           = EXCLUDED.status,
           failure_category = EXCLUDED.failure_category,
           attempts         = lead_notifications.attempts + 1,
           attempted_at     = now()`,
    [input.inquiryId, input.type, input.status, (input.failureCategory ?? '').slice(0, 40)],
  );
}

export type NotificationRow = {
  id: number;
  type: NotificationType;
  channel: string;
  status: NotificationStatus;
  failure_category: string;
  attempts: number;
  attempted_at: Date;
};

export async function notificationsFor(inquiryId: number): Promise<NotificationRow[]> {
  return query<NotificationRow>(
    `SELECT id, type, channel, status, failure_category, attempts, attempted_at
       FROM lead_notifications WHERE inquiry_id = $1 ORDER BY type`,
    [inquiryId],
  );
}
