import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { requestConsent } from '@/lib/consent/server';
import { allows } from '@/lib/consent/state';
import { isClientEvent, isEntityType, isEventName, safePath, type EventName } from '@/lib/analytics/events';
import { recordEvent } from '@/lib/analytics/record';
import {
  SESSION_COOKIE,
  VISITOR_COOKIE,
  VISITOR_COOKIE_MAX_AGE,
  identityCookieOptions,
  resolveVisit,
  visitContextFrom,
} from '@/lib/analytics/visitors';
import { clientIp } from '@/lib/security/ingress';
import { allow } from '@/lib/security/rate-limit';

export const runtime = 'nodejs';

/**
 * GP-06.2 — the first-party collection endpoint.
 *
 * The only place browser events enter the system, and it is built to be the narrow part of
 * the pipe rather than a convenience:
 *
 *   * **Consent is checked here, on the server.** The request body cannot grant
 *     permission. `requestConsent()` reads the server's own signed cookie, and without a
 *     resolved analytics permission the endpoint stores nothing and creates no identifier
 *     — it answers 204 so the page has nothing to handle.
 *   * **Event names come from the registry.** Anything else is refused. The three
 *     authoritative events are refused from a browser whatever it sends, because whether a
 *     lead exists is something this database knows.
 *   * **Payloads are allowlisted, not filtered.** `sanitizeProps` keeps the named fields
 *     and drops the rest.
 *   * **Timestamps are the server's.** Nothing in the body sets a time.
 *   * **Same-origin, size-capped, batch-capped and rate-limited.** A beacon endpoint that
 *     accepts unbounded batches is a way to fill a table.
 *   * **It never breaks the page.** Every failure path returns a small JSON body or 204;
 *     an analytics failure must not affect navigation or an inquiry.
 */

const MAX_BODY = 16 * 1024;
const MAX_BATCH = 20;

type IncomingEvent = {
  name?: unknown;
  id?: unknown;
  path?: unknown;
  entityType?: unknown;
  entityId?: unknown;
  cta?: unknown;
  props?: unknown;
};

/** Nothing to say, and deliberately nothing for the page to interpret. */
const noContent = () => new NextResponse(null, { status: 204, headers: { 'cache-control': 'no-store' } });

export async function POST(request: Request) {
  // Same-origin only.
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== request.headers.get('host')) return noContent();
    } catch {
      return noContent();
    }
  }

  const ip = clientIp(request.headers);
  // A page view every few seconds for an hour is a plausible reader; several hundred is
  // not. The limit is on the request, and the batch cap bounds what one request can carry.
  if (!(await allow('analytics', ip))) return noContent();

  if (Number(request.headers.get('content-length')) > MAX_BODY) return noContent();

  const { state, settings } = await requestConsent();
  // The gate. No permission, no identifier, no row, nothing echoed back.
  if (!allows(state, 'analytics')) return noContent();

  let body: { events?: unknown; context?: unknown };
  try {
    body = (await request.json()) as { events?: unknown; context?: unknown };
  } catch {
    return noContent();
  }

  const incoming = Array.isArray(body.events) ? (body.events as IncomingEvent[]).slice(0, MAX_BATCH) : [];
  if (!incoming.length) return noContent();

  const context = visitContextFrom(body.context, { marketingAllowed: allows(state, 'marketing') });

  const jar = await cookies();
  const visit = await resolveVisit({
    state,
    existingVisitorId: jar.get(VISITOR_COOKIE)?.value,
    existingSessionId: jar.get(SESSION_COOKIE)?.value,
    context,
    sessionTimeoutMinutes: settings.sessionTimeoutMinutes,
  });
  if (!visit) return noContent();

  let accepted = 0;
  for (const event of incoming) {
    if (!isEventName(event.name)) continue;
    const name = event.name as EventName;
    // A browser does not get to assert a lead, a qualification or a conversion.
    if (!isClientEvent(name)) continue;

    const entityId = Number(event.entityId);
    const ok = await recordEvent({
      name,
      eventId: typeof event.id === 'string' ? event.id : undefined,
      visitorId: visit.visitorId,
      sessionId: visit.sessionId,
      path: safePath(event.path) || context.path,
      entityType: isEntityType(event.entityType) ? event.entityType : null,
      entityId: Number.isInteger(entityId) && entityId > 0 ? entityId : null,
      ctaId: typeof event.cta === 'string' && /^[a-z0-9][a-z0-9_-]{0,59}$/.test(event.cta) ? event.cta : null,
      utm: { source: context.utm.source, medium: context.utm.medium, campaign: context.utm.campaign },
      props: event.props,
    });
    if (ok) accepted += 1;
  }

  // The identifiers are refreshed on every eligible request, so an active visitor's cookie
  // does not expire mid-visit. `httpOnly`, so the page cannot read them back.
  jar.set(VISITOR_COOKIE, visit.visitorId, identityCookieOptions(VISITOR_COOKIE_MAX_AGE));
  jar.set(SESSION_COOKIE, visit.sessionId, identityCookieOptions(settings.sessionTimeoutMinutes * 60));

  return NextResponse.json({ ok: true, accepted }, { headers: { 'cache-control': 'no-store' } });
}
