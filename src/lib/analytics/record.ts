import crypto from 'node:crypto';
import { query, queryOne } from '@/lib/db';
import { EVENTS, sanitizeProps, type EventName } from './events';
import { touchSessionCounters } from './visitors';

/**
 * GP-06.2 — writing events.
 *
 * Three properties this module is responsible for:
 *
 * 1. **Idempotence.** `event_id` is unique, and every insert is `ON CONFLICT DO NOTHING`.
 *    A beacon that is retried after a flaky connection, or a conversion recorded twice by
 *    two code paths, produces one row. For the authoritative events that matters most:
 *    "leads created" has to be a count of leads.
 * 2. **A server-set timestamp.** `occurred_at` defaults to `now()` in the database and is
 *    never taken from the caller. A client-supplied time is a client-supplied fact.
 * 3. **Nothing beyond the allowlist.** `sanitizeProps` runs here as well as at the
 *    endpoint, so an internal caller cannot bypass it by constructing its own payload.
 *
 * Analytics must never break the website. Every function here swallows its own failures
 * and reports them as a boolean: a page view that could not be counted is a lost page
 * view, and a lost page view is not worth a broken page or a failed inquiry.
 */

export type EventInput = {
  name: EventName;
  /** Supplied by the caller so a retry is the same event. Generated when absent. */
  eventId?: string;
  visitorId?: string | null;
  sessionId?: string | null;
  path?: string;
  entityType?: string | null;
  entityId?: number | null;
  ctaId?: string | null;
  inquiryId?: number | null;
  utm?: { source?: string; medium?: string; campaign?: string };
  props?: unknown;
};

export async function recordEvent(input: EventInput): Promise<boolean> {
  const eventId = input.eventId && isUuid(input.eventId) ? input.eventId : crypto.randomUUID();
  try {
    const inserted = await queryOne<{ id: string }>(
      `INSERT INTO analytics_events
         (event_id, name, visitor_id, session_id, path, entity_type, entity_id, cta_id,
          inquiry_id, utm_source, utm_medium, utm_campaign, props)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
       ON CONFLICT (event_id) DO NOTHING
       RETURNING id`,
      [
        eventId,
        input.name,
        input.visitorId ?? null,
        input.sessionId ?? null,
        input.path ?? '',
        input.entityType ?? null,
        input.entityId ?? null,
        input.ctaId ?? null,
        input.inquiryId ?? null,
        input.utm?.source ?? '',
        input.utm?.medium ?? '',
        input.utm?.campaign ?? '',
        JSON.stringify(sanitizeProps(input.name, input.props)),
      ],
    );
    if (inserted && input.sessionId) {
      await touchSessionCounters(input.sessionId, input.name === 'page_view').catch(() => {});
    }
    return Boolean(inserted);
  } catch {
    return false;
  }
}

/**
 * Records an event the server asserts about a lead.
 *
 * Only written when the lead has a visitor association — that is, when a consented session
 * submitted it. A lead with no association produces no event here, and the dashboard reads
 * the lead count from `inquiries` rather than from this table, so an untracked lead is
 * still counted as a lead. That split is deliberate: it keeps the funnel's session stages
 * honest without making the lead total depend on whether somebody accepted cookies.
 *
 * `logicalKey` makes the event id deterministic, so the same fact recorded twice — by a
 * retry, or by two administrators clicking at once — is one row.
 */
export async function recordLeadEvent(
  name: Extract<EventName, 'lead_created' | 'lead_qualified' | 'lead_converted'>,
  inquiryId: number,
): Promise<boolean> {
  if (!EVENTS[name].authoritative) return false;
  try {
    const link = await queryOne<{ visitor_id: string; session_id: string | null }>(
      `SELECT visitor_id, session_id FROM lead_visitors WHERE inquiry_id = $1`,
      [inquiryId],
    );
    if (!link) return false;

    const attribution = await queryOne<{ utm_source: string; utm_medium: string; utm_campaign: string }>(
      `SELECT utm_source, utm_medium, utm_campaign FROM lead_attribution WHERE inquiry_id = $1`,
      [inquiryId],
    );

    return await recordEvent({
      name,
      eventId: deterministicId(`${name}:${inquiryId}`),
      visitorId: link.visitor_id,
      sessionId: link.session_id,
      inquiryId,
      utm: attribution
        ? {
            source: attribution.utm_source,
            medium: attribution.utm_medium,
            campaign: attribution.utm_campaign,
          }
        : undefined,
    });
  } catch {
    return false;
  }
}

/**
 * A stable UUID for one logical fact.
 *
 * Derived from the fact itself rather than random, so the uniqueness constraint does the
 * deduplication without this code having to remember what it already sent. Formatted as a
 * v4-shaped UUID because the column is a UUID; it is not random and is not meant to be.
 */
export function deterministicId(key: string): string {
  const hash = crypto.createHash('sha256').update(`rb-analytics:${key}`).digest('hex');
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `4${hash.slice(13, 16)}`,
    `8${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join('-');
}

/**
 * Associates a lead with the session that submitted it.
 *
 * Only ever forwards, and only from the submitting session. There is no path here that
 * walks back over browsing that happened before permission existed: a visitor who accepted
 * analytics after reading three pages has those three pages uncounted, and that is the
 * correct outcome rather than a gap to be filled.
 */
export async function associateLead(input: {
  inquiryId: number;
  visitorId: string;
  sessionId: string | null;
}): Promise<boolean> {
  try {
    const rows = await query<{ inquiry_id: number }>(
      `INSERT INTO lead_visitors (inquiry_id, visitor_id, session_id, basis)
       VALUES ($1, $2, $3, 'submitted_in_session')
       ON CONFLICT (inquiry_id) DO NOTHING
       RETURNING inquiry_id`,
      [input.inquiryId, input.visitorId, input.sessionId],
    );
    return rows.length > 0;
  } catch {
    return false;
  }
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
