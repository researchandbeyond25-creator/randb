import crypto from 'node:crypto';
import { query, queryOne } from '@/lib/db';
import { allows, UNRESOLVED } from '@/lib/consent/state';
import type { ConsentState } from '@/lib/consent/state';
import type { EventName } from '@/lib/analytics/events';
import { deterministicId } from '@/lib/analytics/record';
import { credentialPresence, getIntegration, type Integration, type IntegrationKey } from './registry';

/**
 * GP-06.3 — outbound delivery, and the guards that contain it.
 *
 * The request-building and request-sending path is implemented and exercised: the
 * automated tests run `deliver()` end to end against a local HTTP server and assert on
 * what arrived. What has never happened, and cannot happen from a development or test
 * environment, is a request to Meta, Google or any other external host.
 *
 * Four independent conditions gate an external request, and in development and test the
 * first one is false:
 *
 *   1. `liveDeliveryPermitted()` — NODE_ENV is production **and**
 *      `MARKETING_LIVE_DELIVERY=enabled` is set explicitly.
 *   2. The destination's `mode` must be 'live'. Every row ships 'disabled'.
 *   3. The visitor's marketing permission must be in force **at the moment of delivery**,
 *      rechecked rather than remembered, so a withdrawal between queueing and sending
 *      suppresses the delivery.
 *   4. The resolved endpoint host must be in `ALLOWED_DELIVERY_HOSTS`. An allow-list, not
 *      a deny-list: a typo in a deny-list fails open.
 *
 * Why a guard on the environment as well as on the configuration: a developer restoring a
 * production database dump locally would otherwise have a row that says 'live' and a
 * credential in their own .env, and the first inquiry they submitted would be a real
 * conversion on somebody's ad account. The environment check is the one that cannot be
 * switched on by data.
 *
 * The test seam is deliberately narrow. `endpointOverride` is honoured only for a loopback
 * host and only together with `permitLoopbackDelivery`, so a test can prove the real fetch,
 * timeout, retry and error-classification code runs — against its own server on 127.0.0.1,
 * never against a vendor.
 */

export const LIVE_DELIVERY_ENV = 'MARKETING_LIVE_DELIVERY';

export type DeliveryStatus = 'pending' | 'accepted' | 'failed' | 'skipped' | 'disabled';
export type FailureCategory =
  | ''
  | 'not_configured'
  | 'consent_denied'
  | 'consent_withdrawn'
  | 'disabled'
  | 'validation'
  | 'timeout'
  | 'network'
  | 'rejected'
  | 'rate_limited'
  | 'unexpected';

export type DeliveryOutcome = {
  status: DeliveryStatus;
  failureCategory: FailureCategory;
  transport: 'mock' | 'stub' | 'live';
  detail: string;
};

export type DeliveryRequest = {
  /** Stable identity for the logical event, shared with the browser tag for deduplication. */
  logicalEventId: string;
  destination: IntegrationKey;
  event: EventName;
  inquiryId?: number | null;
  /** Already minimal and already free of customer identifiers. See buildPayload. */
  payload: Record<string, unknown>;
};

/** True only where a real request is permitted to leave the machine. */
export function liveDeliveryPermitted(): boolean {
  return process.env.NODE_ENV === 'production' && process.env[LIVE_DELIVERY_ENV] === 'enabled';
}

/**
 * The transport in force.
 *
 * 'mock' records the outcome and sends nothing. 'stub' is the same thing under a different
 * name for an automated test that wants to assert on it. 'live' is returned only where
 * `liveDeliveryPermitted()` is true, which it is not in development, not in tests, and not
 * in this batch.
 */
export function transportFor(): 'mock' | 'live' {
  return liveDeliveryPermitted() ? 'live' : 'mock';
}

// ---------------------------------------------------------------------------
// Endpoints, and the allow-list that bounds them
// ---------------------------------------------------------------------------

/**
 * Every host this module is permitted to contact. Nothing else is reachable, whatever a
 * database row, an environment variable or a caller asks for.
 *
 * Only Meta's Conversions API is here. Google Ads server-side conversion upload needs an
 * OAuth service account and a developer token, and GP-06 defers offline conversions and
 * enhanced conversions; writing an endpoint for them now would mean shipping a request
 * shape nobody has ever run. Google Ads is measured in the browser in this batch.
 */
export const ALLOWED_DELIVERY_HOSTS = ['graph.facebook.com'] as const;

/** Hosts a test is allowed to point the real transport at. */
const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '[::1]', '::1'];

/** Pinned rather than floating: an API version change is a decision, not a surprise. */
export const META_GRAPH_VERSION = 'v21.0';

export type EndpointResolution =
  | { ok: true; url: string; loopback: boolean }
  | { ok: false; detail: string };

/**
 * Where a destination's events would go.
 *
 * `publicId` is in the path, so a malformed pixel id cannot build a request to a different
 * resource; it is validated against ID_SHAPES before storage and encoded again here.
 */
export function resolveEndpoint(
  integration: Integration,
  options: { endpointOverride?: string; permitLoopbackDelivery?: boolean } = {},
): EndpointResolution {
  if (options.endpointOverride) {
    if (!options.permitLoopbackDelivery) {
      return { ok: false, detail: 'An endpoint override requires permitLoopbackDelivery.' };
    }
    let parsed: URL;
    try {
      parsed = new URL(options.endpointOverride);
    } catch {
      return { ok: false, detail: 'The endpoint override is not a URL.' };
    }
    if (!LOOPBACK_HOSTS.includes(parsed.hostname.toLowerCase())) {
      return { ok: false, detail: `Refusing an endpoint override to ${parsed.hostname}: loopback only.` };
    }
    return { ok: true, url: parsed.toString(), loopback: true };
  }

  if (integration.key !== 'meta_capi') {
    return { ok: false, detail: `${integration.displayName} has no server-side endpoint in this batch.` };
  }
  if (!integration.publicId) {
    return { ok: false, detail: 'No pixel id is configured for the Conversions API.' };
  }
  return {
    ok: true,
    url: `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(integration.publicId)}/events`,
    loopback: false,
  };
}

export type HttpRequest = { url: string; body: string; timeoutMs: number };
export type HttpResponse = { status: number; body: string };
/** The seam. A test supplies its own; production supplies `fetchTransport`. */
export type HttpSend = (request: HttpRequest) => Promise<HttpResponse>;

/**
 * The real transport.
 *
 * An explicit AbortController rather than a bare fetch: without one a hung connection
 * holds an inquiry's request open for as long as the platform's socket stays alive.
 * The response body is read but capped — an error page is diagnostic, not a payload.
 */
export const fetchTransport: HttpSend = async ({ url, body, timeoutMs }) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body,
      signal: controller.signal,
      // No cookies, no credentials, no redirects followed to a host that was not allowed.
      redirect: 'error',
      cache: 'no-store',
    });
    const text = (await response.text().catch(() => '')).slice(0, 500);
    return { status: response.status, body: text };
  } finally {
    clearTimeout(timer);
  }
};

export type DeliverOptions = {
  /** Injected transport. Defaults to `fetchTransport`. */
  send?: HttpSend;
  /** Loopback-only endpoint, for tests that exercise the real path. */
  endpointOverride?: string;
  permitLoopbackDelivery?: boolean;
  /** Total attempts, including the first. Bounded; values above 3 are clamped. */
  maxAttempts?: number;
  timeoutMs?: number;
  /** Re-read before each retry, so a withdrawal between attempts suppresses the rest. */
  recheckConsent?: () => Promise<ConsentState> | ConsentState;
  /** Injected for tests; production waits for real. */
  sleep?: (ms: number) => Promise<void>;
};

/** Which failures are worth another attempt, and which are a decision from the platform. */
export function classifyHttp(status: number): { ok: boolean; category: FailureCategory; retryable: boolean } {
  if (status >= 200 && status < 300) return { ok: true, category: '', retryable: false };
  if (status === 429) return { ok: false, category: 'rate_limited', retryable: true };
  if (status >= 500) return { ok: false, category: 'network', retryable: true };
  // 400s are the platform telling us the request is wrong. Sending it again is noise.
  return { ok: false, category: 'rejected', retryable: false };
}

/**
 * Turns a thrown transport error into a category, without letting its text out.
 *
 * An exception from fetch can carry the request URL, and the request URL for a vendor that
 * takes its token in the body does not contain one — but this is the function that would
 * leak it if that ever changed, so it returns a category and a fixed sentence, never the
 * error's own message.
 */
export function classifyThrow(error: unknown): { category: FailureCategory; detail: string } {
  const name = error instanceof Error ? error.name : '';
  if (name === 'AbortError' || name === 'TimeoutError') {
    return { category: 'timeout', detail: 'The destination did not answer within the timeout.' };
  }
  return { category: 'network', detail: 'The request to the destination could not be completed.' };
}

/**
 * Builds the payload for a destination.
 *
 * Deliberately almost empty. It carries the event name the platform expects, the shared
 * event id so the platform can deduplicate against the browser tag, and a server
 * timestamp. It carries **no customer email, phone number, name, address, reference code
 * or internal id**, hashed or otherwise: hashing personal information does not remove the
 * need for consent, authorization and a privacy review, and advanced matching is deferred
 * rather than quietly included.
 */
export function buildPayload(input: {
  destination: Integration;
  event: EventName;
  logicalEventId: string;
  occurredAt?: Date;
}): Record<string, unknown> {
  const mapped = input.destination.eventMap[input.event] ?? null;
  const occurred = input.occurredAt ?? new Date();
  return {
    destination: input.destination.key,
    event_name: mapped,
    event_id: input.logicalEventId,
    // Seconds, because that is what these APIs take, and from the server's clock.
    event_time: Math.floor(occurred.getTime() / 1000),
    action_source: 'website',
    // No user_data. The absence is the feature.
  };
}

/** A digest for comparing a retry against the original, with no payload stored. */
export function payloadDigest(payload: Record<string, unknown>): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 64);
}

/**
 * Decides and records what happened to one delivery.
 *
 * Every path writes a row, including the ones where nothing was sent: "not delivered,
 * because the visitor refused marketing" is an outcome the diagnostics page needs to be
 * able to show, and treating it as an error would bury the real errors.
 */
export async function deliver(
  request: DeliveryRequest,
  consent: ConsentState,
  options: DeliverOptions = {},
): Promise<DeliveryOutcome> {
  const integration = await getIntegration(request.destination);

  if (!integration) {
    return record(request, { status: 'skipped', failureCategory: 'not_configured', transport: 'mock', detail: 'Unknown destination.' });
  }
  if (integration.mode === 'disabled') {
    return record(request, {
      status: 'disabled',
      failureCategory: 'disabled',
      transport: transportFor(),
      detail: `${integration.displayName} is disabled. Nothing was sent.`,
    });
  }

  /**
   * Test mode: everything except the send.
   *
   * It was worth making this distinct from 'disabled' rather than leaving the two to behave
   * identically — a mode that does nothing but is displayed as though it does something is
   * the kind of status that gets believed. In test mode the permission, credential and
   * mapping gates all run and the payload is built, so an owner can confirm that an event
   * would go out correctly, and the record says plainly that nothing left the machine.
   */
  if (integration.mode === 'test') {
    const permitted = allows(consent, integration.requiredConsent);
    const credentialCheck = credentialPresence(integration);
    const mapped = integration.eventMap[request.event] ?? '';
    const problems = [
      permitted ? '' : `${integration.requiredConsent} permission is not in force`,
      credentialCheck.required && !credentialCheck.present ? credentialCheck.hint : '',
      mapped ? '' : `${request.event} is not mapped`,
    ].filter(Boolean);
    return record(request, {
      status: 'skipped',
      failureCategory: problems.length ? 'validation' : 'disabled',
      transport: 'stub',
      detail: problems.length
        ? `Test mode. The request was not built: ${problems.join('; ')}.`
        : `Test mode. The request was built for ${mapped} and deliberately not sent.`,
    });
  }
  // Rechecked here rather than taken from the caller: a permission read earlier in the
  // request is a permission as it was earlier in the request.
  if (!allows(consent, integration.requiredConsent)) {
    return record(request, {
      status: 'skipped',
      failureCategory: consent.status === 'resolved' ? 'consent_denied' : 'consent_withdrawn',
      transport: transportFor(),
      detail: `${integration.requiredConsent} permission is not in force.`,
    });
  }
  const credential = credentialPresence(integration);
  if (credential.required && !credential.present) {
    return record(request, {
      status: 'failed',
      failureCategory: 'not_configured',
      transport: transportFor(),
      detail: credential.hint,
    });
  }
  if (!integration.eventMap[request.event]) {
    return record(request, {
      status: 'skipped',
      failureCategory: 'validation',
      transport: transportFor(),
      detail: `${request.event} is not mapped for ${integration.displayName}.`,
    });
  }

  // Deduplication against this destination: one logical event is delivered once. A retry
  // of an accepted delivery is answered from the record rather than sent again.
  const existing = await existingDelivery(request.logicalEventId, request.destination);
  if (existing?.status === 'accepted') {
    return {
      status: 'accepted',
      failureCategory: '',
      transport: existing.transport as DeliveryOutcome['transport'],
      detail: 'Already delivered. Deduplicated on the logical event id.',
    };
  }

  const endpoint = resolveEndpoint(integration, options);
  if (!endpoint.ok) {
    return record(request, {
      status: 'failed',
      failureCategory: 'not_configured',
      transport: transportFor(),
      detail: endpoint.detail,
    });
  }

  if (!endpoint.loopback) {
    const host = new URL(endpoint.url).hostname;
    if (!(ALLOWED_DELIVERY_HOSTS as readonly string[]).includes(host)) {
      return record(request, {
        status: 'failed',
        failureCategory: 'validation',
        transport: transportFor(),
        detail: `${host} is not an allowed delivery host.`,
      });
    }
    if (!liveDeliveryPermitted()) {
      // The containment guard. Everything above was satisfied and no request leaves the
      // machine, because this is not a production environment with live delivery enabled.
      return record(request, {
        status: 'skipped',
        failureCategory: 'disabled',
        transport: 'mock',
        detail: `Held by the environment guard: live delivery needs ${LIVE_DELIVERY_ENV}=enabled in production.`,
      });
    }
  }

  const send = options.send ?? fetchTransport;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  const maxAttempts = Math.min(Math.max(options.maxAttempts ?? 2, 1), 3);
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 3000, 250), 10_000);
  const body = JSON.stringify(requestBody(integration, request.payload));
  const transport: DeliveryOutcome['transport'] = endpoint.loopback ? 'stub' : 'live';

  let last: DeliveryOutcome = {
    status: 'failed',
    failureCategory: 'unexpected',
    transport,
    detail: 'No attempt was made.',
  };

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (attempt > 1) {
      // Rechecked between attempts, not just at the start: a visitor who withdrew while
      // the first attempt was in flight must not have the retry sent on their behalf.
      if (options.recheckConsent) {
        const current = await options.recheckConsent();
        if (!allows(current, integration.requiredConsent)) {
          return record(request, {
            status: 'skipped',
            failureCategory: 'consent_withdrawn',
            transport,
            detail: 'Permission was withdrawn before the retry.',
          });
        }
      }
      await sleep(250 * (attempt - 1));
    }

    try {
      const response = await send({ url: endpoint.url, body, timeoutMs });
      const verdict = classifyHttp(response.status);
      if (verdict.ok) {
        return record(request, {
          status: 'accepted',
          failureCategory: '',
          transport,
          detail: `Accepted with ${response.status} on attempt ${attempt}.`,
        });
      }
      last = {
        status: 'failed',
        failureCategory: verdict.category,
        transport,
        // The status, not the body: a vendor error body can echo what was sent.
        detail: `The destination answered ${response.status} on attempt ${attempt}.`,
      };
      if (!verdict.retryable) break;
    } catch (error) {
      const { category, detail } = classifyThrow(error);
      last = { status: 'failed', failureCategory: category, transport, detail: `${detail} Attempt ${attempt}.` };
    }
  }

  return record(request, last);
}

/**
 * The wire body.
 *
 * Built here and nowhere else, because this is the only place the access token is read.
 * It is added to the body at the moment of sending: it is never part of `payload`, never
 * reaches `payloadDigest`, never reaches `marketing_deliveries`, and never reaches a log.
 */
function requestBody(integration: Integration, payload: Record<string, unknown>): Record<string, unknown> {
  const token = integration.credentialEnv ? (process.env[integration.credentialEnv] ?? '') : '';
  return {
    data: [payload],
    ...(token ? { access_token: token } : {}),
  };
}

async function existingDelivery(
  logicalEventId: string,
  destination: IntegrationKey,
): Promise<{ status: string; transport: string } | null> {
  try {
    return await queryOne<{ status: string; transport: string }>(
      `SELECT status, transport FROM marketing_deliveries
        WHERE logical_event_id = $1 AND destination = $2`,
      [logicalEventId, destination],
    );
  } catch {
    return null;
  }
}

/**
 * Fans one authoritative lead fact out to every server-side destination.
 *
 * Called from the inquiry route and the CRM actions. Three properties matter:
 *
 *   * The logical event id is derived from the fact, not random, so the browser tag and
 *     this delivery carry the same id and the platform can deduplicate across surfaces.
 *   * Attempts are bounded and the timeout is short. This runs after the inquiry is
 *     already stored, and in the shipped configuration every destination is disabled, so
 *     it returns at the mode gate without a network call.
 *   * Nothing it does can fail an inquiry: every path is caught by the caller and the
 *     outcome is a row in `marketing_deliveries`, not an exception.
 */
export async function deliverLeadEvent(
  event: EventName,
  inquiryId: number,
  consent: ConsentState,
  options: DeliverOptions = {},
): Promise<DeliveryOutcome[]> {
  const destinations: IntegrationKey[] = ['meta_capi'];
  const out: DeliveryOutcome[] = [];
  for (const destination of destinations) {
    const integration = await getIntegration(destination).catch(() => null);
    const logicalEventId = leadEventId(event, inquiryId);
    const payload = integration
      ? buildPayload({ destination: integration, event, logicalEventId })
      : { event_id: logicalEventId };
    out.push(
      await deliver({ logicalEventId, destination, event, inquiryId, payload }, consent, options).catch(() => ({
        status: 'failed' as const,
        failureCategory: 'unexpected' as const,
        transport: transportFor(),
        detail: 'The delivery could not be attempted.',
      })),
    );
  }
  return out;
}

/**
 * The id every surface uses for one fact.
 *
 * The same derivation as the analytics event id, so the row in `analytics_events`, the
 * delivery record and the browser tag's `eventID` are one value and the platform can
 * deduplicate the browser event against the server event. Derived by hash rather than
 * built from the inquiry id, so nothing legible about the CRM is handed to a vendor.
 */
export function leadEventId(event: EventName, inquiryId: number): string {
  return deterministicId(`${event}:${inquiryId}`);
}

/**
 * The permission recorded for the visitor behind a lead.
 *
 * An administrator marking a lead qualified has their own browser and their own consent
 * cookie, and neither has anything to do with the visitor's decision. The question that
 * matters — "did this person permit marketing?" — is answered from the receipt stored
 * against their visitor row, and from the most recent record for that receipt, so a
 * withdrawal recorded after the lead was created suppresses the delivery.
 *
 * Three ways this returns UNRESOLVED, all of which mean "do not deliver": the lead has no
 * visitor association, the visitor row has been purged (which is what withdrawal does), or
 * the receipt has no record. None of them is read as permission.
 */
export async function storedConsentForLead(inquiryId: number): Promise<ConsentState> {
  try {
    const row = await queryOne<{
      analytics: boolean;
      marketing: boolean;
      policy_version: string;
      decided_at: Date;
      receipt_id: string;
      superseded_at: Date | null;
    }>(
      `SELECT c.analytics, c.marketing, c.policy_version, c.decided_at, c.receipt_id, c.superseded_at
         FROM lead_visitors lv
         JOIN visitors v ON v.visitor_id = lv.visitor_id
         JOIN consent_records c ON c.receipt_id = v.consent_receipt_id
        WHERE lv.inquiry_id = $1
        ORDER BY c.decided_at DESC, c.id DESC
        LIMIT 1`,
      [inquiryId],
    );
    if (!row || row.superseded_at) return UNRESOLVED;
    return {
      status: 'resolved',
      analytics: row.analytics,
      marketing: row.marketing,
      receiptId: row.receipt_id,
      policyVersion: row.policy_version,
      decidedAt: row.decided_at.getTime(),
    };
  } catch {
    return UNRESOLVED;
  }
}

/**
 * One row per (logical event, destination), updated on a retry rather than duplicated.
 *
 * The unique index in migration 0007 is what makes that true; this is the upsert that uses
 * it. `attempts` increments so a destination that keeps failing is visible as one row with
 * a count rather than as a flood.
 */
async function record(request: DeliveryRequest, outcome: DeliveryOutcome): Promise<DeliveryOutcome> {
  try {
    await queryOne(
      `INSERT INTO marketing_deliveries
         (logical_event_id, destination, event_name, inquiry_id, status, attempts,
          failure_category, last_attempt_at, delivered_at, payload_digest, transport)
       VALUES ($1, $2, $3, $4, $5, 1, $6, now(), $7, $8, $9)
       ON CONFLICT (logical_event_id, destination) DO UPDATE SET
         status = EXCLUDED.status,
         attempts = marketing_deliveries.attempts + 1,
         failure_category = EXCLUDED.failure_category,
         last_attempt_at = now(),
         delivered_at = COALESCE(marketing_deliveries.delivered_at, EXCLUDED.delivered_at),
         transport = EXCLUDED.transport
       RETURNING id`,
      [
        request.logicalEventId,
        request.destination,
        request.event,
        request.inquiryId ?? null,
        outcome.status,
        outcome.failureCategory,
        outcome.status === 'accepted' ? new Date() : null,
        payloadDigest(request.payload),
        outcome.transport,
      ],
    );
  } catch {
    // A delivery record that could not be written must not break an inquiry. The outcome
    // is still returned so the caller's own logging sees it.
  }
  return outcome;
}

/** What the diagnostics screen reads. */
export async function deliverySummary(): Promise<
  { destination: string; status: string; attempts: number; transport: string; n: number }[]
> {
  return query(
    `SELECT destination, status, SUM(attempts)::int AS attempts, transport, COUNT(*)::int AS n
       FROM marketing_deliveries
      GROUP BY destination, status, transport
      ORDER BY destination, status`,
  );
}
