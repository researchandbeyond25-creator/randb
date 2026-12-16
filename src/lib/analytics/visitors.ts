import crypto from 'node:crypto';
import { queryOne, transaction } from '@/lib/db';
import type { ConsentState } from '@/lib/consent/state';
import { safePath, safeReferrerHost } from './events';

/**
 * GP-06.2 — visitors and sessions.
 *
 * What a visitor id is: a random UUID, generated here, stored in a first-party cookie, and
 * connected to nothing. It is not derived from the IP address, the user agent, the screen,
 * the language, a canvas or anything else about the device. It cannot be recognised on
 * another site. It is **pseudonymous, not anonymous** — while the cookie exists it links
 * one browser's page views together, and that is both its purpose and the reason it needs
 * permission.
 *
 * What it is not, and what there is no code for anywhere in this file: fingerprinting of
 * any kind, cross-site matching, a raw IP as an identity, or a hidden identifier that
 * survives withdrawal. `visitors.consent_receipt_id` ties every identifier to the
 * permission that created it, so withdrawal can find and delete exactly those rows.
 *
 * The one hard rule: nothing in here runs without `state.status === 'resolved'` and
 * `state.analytics === true`. Every entry point checks it, and checks it against the
 * server's own signed cookie rather than anything the request body claims.
 */

export const VISITOR_COOKIE = 'rb_vid';
export const SESSION_COOKIE = 'rb_sid';

/** Matches the visitor identifier retention default; refreshed on each eligible visit. */
export const VISITOR_COOKIE_MAX_AGE = 400 * 86_400;

export type VisitContext = {
  /** The path the visitor is on now. Query string already removed. */
  path: string;
  /** The path the session started on. */
  landingPath: string;
  referrer: string;
  utm: { source: string; medium: string; campaign: string; content: string; term: string };
  clickIds: { gclid: string; gbraid: string; wbraid: string; fbclid: string };
  locale: 'bn' | 'en';
};

export type VisitIdentity = { visitorId: string; sessionId: string; isNewVisitor: boolean; isNewSession: boolean };

function uuid(): string {
  return crypto.randomUUID();
}

const clean = (value: unknown, max: number): string => {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return '';
  // Control characters have no business in a campaign parameter, and a newline in one is
  // the shape log-injection takes.
  return /[\u0000-\u001f\u007f]/u.test(trimmed) ? '' : trimmed;
};

/**
 * Builds a visit context from whatever the browser sent, trusting none of it.
 *
 * Every value here is attacker-controlled by definition — it comes off a query string. The
 * caps match the column constraints in migration 0006, so a value that would be refused by
 * the database is dropped here with an explanation instead.
 */
export function visitContextFrom(input: unknown, options: { marketingAllowed: boolean }): VisitContext {
  const body = (input ?? {}) as Record<string, unknown>;
  const utmIn = (body.utm ?? {}) as Record<string, unknown>;
  const clickIn = (body.click ?? {}) as Record<string, unknown>;
  return {
    path: safePath(body.path),
    landingPath: safePath(body.landingPath) || safePath(body.path),
    referrer: safeReferrerHost(body.referrer),
    utm: {
      source: clean(utmIn.source, 150),
      medium: clean(utmIn.medium, 150),
      campaign: clean(utmIn.campaign, 150),
      content: clean(utmIn.content, 150),
      term: clean(utmIn.term, 150),
    },
    // Paid click identifiers are marketing data. Without marketing permission they are not
    // stored at all — not blanked later, not kept "just for attribution".
    clickIds: options.marketingAllowed
      ? {
          gclid: clean(clickIn.gclid, 200),
          gbraid: clean(clickIn.gbraid, 200),
          wbraid: clean(clickIn.wbraid, 200),
          fbclid: clean(clickIn.fbclid, 200),
        }
      : { gclid: '', gbraid: '', wbraid: '', fbclid: '' },
    locale: body.locale === 'en' ? 'en' : 'bn',
  };
}

/**
 * How the source of a session was determined.
 *
 * Same vocabulary as GP-05's lead attribution, and the same rule: 'unknown' is what we say
 * when nothing was observed, and it is never reported as direct traffic. 'direct' is a
 * real observation — the page was opened with no campaign parameters and no referrer, by a
 * visitor who had already permitted analytics, so the absence was actually seen.
 */
export function provenanceOf(context: VisitContext): 'campaign' | 'referrer' | 'direct' {
  const hasCampaign = Object.values(context.utm).some(Boolean);
  if (hasCampaign) return 'campaign';
  if (context.referrer) return 'referrer';
  return 'direct';
}

/**
 * Finds or creates the visitor and session for an eligible request.
 *
 * Returns null when analytics is not permitted. That is the gate: a caller cannot get an
 * identifier out of this function without permission, so there is no path by which an
 * event can reference one.
 *
 * `existing` comes from the request's cookies. A visitor id that is not in the table —
 * because retention removed it, or because somebody invented one — produces a new visitor
 * rather than a row that references nothing.
 */
export async function resolveVisit(input: {
  state: ConsentState;
  existingVisitorId: string | undefined;
  existingSessionId: string | undefined;
  context: VisitContext;
  sessionTimeoutMinutes: number;
}): Promise<VisitIdentity | null> {
  const { state, context } = input;
  if (state.status !== 'resolved' || !state.analytics || !state.receiptId) return null;

  const receiptId = state.receiptId;
  const timeoutMs = input.sessionTimeoutMinutes * 60_000;

  return transaction(async (client) => {
    // --- the visitor -------------------------------------------------------
    let visitorId = isUuid(input.existingVisitorId) ? input.existingVisitorId : null;
    let isNewVisitor = false;

    if (visitorId) {
      const found = await client.query<{ visitor_id: string }>(
        `UPDATE visitors SET last_seen_at = now()
          WHERE visitor_id = $1 AND withdrawn_at IS NULL
          RETURNING visitor_id`,
        [visitorId],
      );
      if (!found.rowCount) visitorId = null;
    }

    if (!visitorId) {
      visitorId = uuid();
      isNewVisitor = true;
      await client.query(
        `INSERT INTO visitors (visitor_id, consent_receipt_id) VALUES ($1, $2)`,
        [visitorId, receiptId],
      );
    }

    // --- the session -------------------------------------------------------
    let sessionId = isUuid(input.existingSessionId) ? input.existingSessionId : null;
    let isNewSession = false;

    if (sessionId) {
      const open = await client.query<{ session_id: string }>(
        `UPDATE visitor_sessions SET last_activity_at = now()
          WHERE session_id = $1 AND visitor_id = $2 AND ended_at IS NULL
            AND last_activity_at > now() - ($3::int * interval '1 millisecond')
          RETURNING session_id`,
        [sessionId, visitorId, timeoutMs],
      );
      if (!open.rowCount) {
        // Either it timed out or it belongs to somebody else. Close the timed-out one so
        // the session count stays a count of finished sessions rather than open ones.
        await client.query(
          `UPDATE visitor_sessions SET ended_at = last_activity_at
            WHERE session_id = $1 AND visitor_id = $2 AND ended_at IS NULL`,
          [sessionId, visitorId],
        );
        sessionId = null;
      }
    }

    if (!sessionId) {
      sessionId = uuid();
      isNewSession = true;
      await client.query(
        `INSERT INTO visitor_sessions
           (session_id, visitor_id, is_first_session, landing_path, referrer_host,
            utm_source, utm_medium, utm_campaign, utm_content, utm_term, provenance,
            gclid, gbraid, wbraid, fbclid, locale)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
                 NULLIF($12,''), NULLIF($13,''), NULLIF($14,''), NULLIF($15,''), $16)`,
        [
          sessionId,
          visitorId,
          isNewVisitor,
          context.landingPath,
          context.referrer,
          context.utm.source,
          context.utm.medium,
          context.utm.campaign,
          context.utm.content,
          context.utm.term,
          provenanceOf(context),
          context.clickIds.gclid,
          context.clickIds.gbraid,
          context.clickIds.wbraid,
          context.clickIds.fbclid,
          context.locale,
        ],
      );
      await client.query(`UPDATE visitors SET session_count = session_count + 1 WHERE visitor_id = $1`, [visitorId]);
    }

    return { visitorId, sessionId, isNewVisitor, isNewSession };
  });
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Cookie attributes for the two identifiers.
 *
 * `httpOnly` is true, unlike the consent cookie: the page has no legitimate reason to read
 * its own visitor id, and a value script can read is a value script can copy somewhere
 * else. The server sets it and the server reads it.
 */
export function identityCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false',
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

/** The current state of a session, for the collection endpoint's bookkeeping. */
export async function touchSessionCounters(sessionId: string, isPageView: boolean): Promise<void> {
  await queryOne(
    `UPDATE visitor_sessions
        SET event_count = event_count + 1,
            page_view_count = page_view_count + CASE WHEN $2 THEN 1 ELSE 0 END,
            last_activity_at = now()
      WHERE session_id = $1
      RETURNING session_id`,
    [sessionId, isPageView],
  );
}
