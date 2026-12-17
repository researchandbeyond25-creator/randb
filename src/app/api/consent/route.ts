import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { clientIp } from '@/lib/security/ingress';
import { allow } from '@/lib/security/rate-limit';
import {
  CONSENT_COOKIE,
  consentCookieOptions,
  encodeConsentCookie,
  isConsentSource,
  newReceiptId,
  sourceFor,
  type ConsentDecisions,
} from '@/lib/consent/state';
import { requestConsent } from '@/lib/consent/server';
import { SESSION_COOKIE as ANALYTICS_SESSION_COOKIE, VISITOR_COOKIE } from '@/lib/analytics/visitors';
import { purgeVisitorsForReceipt, recordDecision } from '@/lib/consent/store';

export const runtime = 'nodejs';

/**
 * Where a consent decision is saved.
 *
 * The decision is written as a signed cookie by the server, not by the browser. That is
 * the whole reason this endpoint exists: a cookie the page could write is a cookie the
 * page could lie about, and the enforcement on every later request reads this cookie.
 *
 * It accepts two booleans and nothing else. It does not accept a visitor id, a receipt
 * id, a timestamp or a policy version from the caller — each of those is decided here, so
 * a client cannot backdate a decision, bind one to a version it never saw, or attach it
 * to somebody else's receipt.
 */

const MAX_BODY = 2 * 1024;

type Body = { analytics?: unknown; marketing?: unknown; source?: unknown; locale?: unknown };

function bad(message: string, status = 400) {
  return NextResponse.json({ ok: false, message }, { status });
}

/**
 * The state of this request's consent, and the wording to ask with.
 *
 * Both together, because the banner is loaded by the browser after the page rather than
 * rendered into it: reading the cookie in a layout would make every public page dynamic,
 * and the site would then be slower for everybody in order to show a banner to the few
 * who have not answered yet. The cost of that choice is one request; the benefit is that
 * nothing optional can run before this answer arrives, because there is nothing to run
 * until it does.
 */
export async function GET(request: Request) {
  const { state, policy, settings } = await requestConsent();
  const lang = new URL(request.url).searchParams.get('lang') === 'en' ? 'en' : 'bn';

  // No cache, ever. A cached consent state is somebody else's consent state.
  return NextResponse.json(
    {
      ok: true,
      status: state.status,
      analytics: state.analytics,
      marketing: state.marketing,
      policyVersion: policy?.version ?? null,
      consentLifetimeDays: settings.consentLifetimeDays,
      policy: policy
        ? {
            headline: lang === 'en' ? policy.headlineEn : policy.headlineBn,
            body: lang === 'en' ? policy.bodyEn : policy.bodyBn,
            privacyPath: policy.privacyPath,
            cookiePath: policy.cookiePath,
            categories: Object.fromEntries(
              Object.entries(policy.categories).map(([key, value]) => [
                key,
                {
                  title: (lang === 'en' ? value.title_en : value.title_bn) ?? '',
                  body: (lang === 'en' ? value.body_en : value.body_bn) ?? '',
                },
              ]),
            ),
          }
        : null,
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}

export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  // Generous enough for a visitor changing their mind a few times, tight enough that the
  // endpoint cannot be used to fill the table.
  if (!(await allow('consent', ip))) {
    return bad('Too many attempts in a short time. Try again in a few minutes.', 429);
  }

  // Same-origin only. This endpoint sets a cookie, so a cross-site caller has no
  // legitimate reason to reach it.
  const origin = request.headers.get('origin');
  if (origin) {
    const host = request.headers.get('host');
    try {
      if (new URL(origin).host !== host) return bad('Cross-origin request refused.', 403);
    } catch {
      return bad('Cross-origin request refused.', 403);
    }
  }

  if (Number(request.headers.get('content-length')) > MAX_BODY) return bad('Request too large.', 413);

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return bad('The request could not be read.');
  }
  if (typeof body?.analytics !== 'boolean' || typeof body?.marketing !== 'boolean') {
    return bad('Both category decisions are required.');
  }

  const control = isConsentSource(body.source) ? body.source : 'preferences_save';
  // 'withdrawal' and 'policy_version_change' are outcomes the server works out; a caller
  // that names one is telling us what it decided rather than what it did.
  if (control === 'withdrawal' || control === 'policy_version_change' || control === 'admin_record') {
    return bad('That source is not available to a visitor.');
  }
  const locale = body.locale === 'en' ? 'en' : 'bn';

  const { state: previous, policy, settings } = await requestConsent();
  if (!policy) return bad('Consent cannot be recorded at the moment. Please try again.', 503);

  const decisions: ConsentDecisions = { analytics: body.analytics, marketing: body.marketing };

  // The receipt is reused when one already exists, so a change of mind supersedes the
  // earlier record instead of starting a second history for the same browser.
  const receiptId = previous.receiptId ?? newReceiptId();
  const source = sourceFor(previous, decisions, control);

  let decidedAt = Date.now();
  try {
    const stored = await recordDecision({ receiptId, policyVersion: policy.version, decisions, source, locale });
    decidedAt = Date.parse(stored.decidedAt);
  } catch {
    // The record is the audit trail, and a decision that was not recorded must not be
    // enforced as if it were: refusing here is what keeps the cookie and the table from
    // disagreeing about what the visitor permitted.
    return bad('Your choice could not be saved. Please try again.', 503);
  }

  const jar = await cookies();

  // Withdrawal removes the first-party identifiers that permission created, on both sides:
  // the records in the database, and the two cookies that point at them. Leaving the
  // cookies in the browser would mean the next request still carried an analytics
  // identifier, which is the thing withdrawal is supposed to end — the consent gate caught
  // exactly that, because the database purge alone passed every server-side check.
  //
  // Failure of the database purge is not allowed to make the withdrawal itself fail: the
  // decision is already recorded and already enforced, so the cleanup is retried by the
  // retention job.
  if (!decisions.analytics) {
    await purgeVisitorsForReceipt(receiptId).catch(() => {});
    jar.delete(VISITOR_COOKIE);
    jar.delete(ANALYTICS_SESSION_COOKIE);
  }

  jar.set(
    CONSENT_COOKIE,
    encodeConsentCookie({ receiptId, policyVersion: policy.version, decisions, decidedAt }),
    consentCookieOptions(settings.consentLifetimeDays * 86_400),
  );

  return NextResponse.json(
    {
      ok: true,
      status: 'resolved',
      analytics: decisions.analytics,
      marketing: decisions.marketing,
      policyVersion: policy.version,
      source,
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}
