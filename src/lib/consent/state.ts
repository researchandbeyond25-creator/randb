import crypto from 'node:crypto';

/**
 * The permission engine. Everything optional in GP-06 asks this module first.
 *
 * Two rules shape the whole file:
 *
 * 1. **Denied is the starting point.** `UNRESOLVED` is what a browser with no decision
 *    gets, and it permits nothing. There is no code path that produces an allowed
 *    category from the absence of information, which is why the type has no optional
 *    booleans: a missing answer is `false`, not `undefined`.
 *
 * 2. **The server decides, not the browser.** The cookie this module reads is signed with
 *    the server's own secret, so a visitor can delete it or replace it but cannot forge a
 *    permission. A request that arrives with a client-supplied "analytics: true" and no
 *    valid signature is unresolved, and unresolved collects nothing.
 *
 * The cookie is strictly necessary in the proper sense: it exists so a decision — and in
 * particular a refusal — survives a reload. It carries no identifier for the person. The
 * receipt id inside it is random, is written for a rejection exactly as it is for an
 * acceptance, and is never attached to an event.
 */

export const CONSENT_COOKIE = 'rb_consent';

/** The three categories. Fixed; the database CHECK constraints name the same three. */
export const CATEGORIES = ['strictly_necessary', 'analytics', 'marketing'] as const;
export type Category = (typeof CATEGORIES)[number];

/** The two a visitor actually decides. Strictly necessary is not offered as a choice. */
export const OPTIONAL_CATEGORIES = ['analytics', 'marketing'] as const;
export type OptionalCategory = (typeof OPTIONAL_CATEGORIES)[number];

export type ConsentDecisions = { analytics: boolean; marketing: boolean };

export type ConsentStatus =
  /** No valid decision on this request. Nothing optional may run. */
  | 'unresolved'
  /** A decision exists and is current. */
  | 'resolved'
  /** A decision exists but was taken against an older policy, or has expired. */
  | 'stale';

export type ConsentState = {
  status: ConsentStatus;
  analytics: boolean;
  marketing: boolean;
  /** Opaque receipt id, present only when a decision was read. */
  receiptId: string | null;
  policyVersion: string | null;
  decidedAt: number | null;
};

/** What an unanswered visitor gets, and what every failure path returns. */
export const UNRESOLVED: ConsentState = {
  status: 'unresolved',
  analytics: false,
  marketing: false,
  receiptId: null,
  policyVersion: null,
  decidedAt: null,
};

/**
 * The one question the rest of the system asks.
 *
 * `strictly_necessary` is always true because the site cannot be served without it and it
 * is never collected about the visitor. Everything else is true only for a resolved
 * decision: a stale one means the visitor has not seen the current disclosures, so the
 * old answer stops applying until they decide again.
 */
export function allows(state: ConsentState, category: Category): boolean {
  if (category === 'strictly_necessary') return true;
  if (state.status !== 'resolved') return false;
  return category === 'analytics' ? state.analytics : state.marketing;
}

/** True while the interface should be asking and nothing optional may run. */
export function needsDecision(state: ConsentState): boolean {
  return state.status !== 'resolved';
}

// ---------------------------------------------------------------------------
// The cookie
// ---------------------------------------------------------------------------

type CookiePayload = {
  /** receipt id */ r: string;
  /** policy version */ v: string;
  /** analytics */ a: 0 | 1;
  /** marketing */ m: 0 | 1;
  /** decided at, ms */ t: number;
};

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error('SESSION_SECRET is missing or shorter than 32 characters. Set it in .env');
  }
  return value;
}

function sign(data: string): string {
  return crypto.createHmac('sha256', secret()).update(`consent:${data}`).digest('base64url');
}

/** A fresh opaque receipt id. Random, not derived from anything about the visitor. */
export function newReceiptId(): string {
  return crypto.randomBytes(16).toString('base64url');
}

export function encodeConsentCookie(input: {
  receiptId: string;
  policyVersion: string;
  decisions: ConsentDecisions;
  decidedAt?: number;
}): string {
  const payload: CookiePayload = {
    r: input.receiptId,
    v: input.policyVersion,
    a: input.decisions.analytics ? 1 : 0,
    m: input.decisions.marketing ? 1 : 0,
    t: input.decidedAt ?? Date.now(),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${encoded}.${sign(encoded)}`;
}

/**
 * Reads a decision off the cookie, or returns UNRESOLVED.
 *
 * `currentVersion` and `lifetimeDays` come from the database, so a policy change or an
 * expiry makes previously valid cookies stale without touching the cookie itself. Stale
 * is not "allowed until we get round to asking" — `allows` already treats it as denied.
 */
export function readConsentCookie(
  raw: string | undefined | null,
  options: { currentVersion: string; lifetimeDays: number; now?: number },
): ConsentState {
  if (!raw) return UNRESOLVED;
  const dot = raw.indexOf('.');
  if (dot <= 0) return UNRESOLVED;
  const encoded = raw.slice(0, dot);
  const signature = raw.slice(dot + 1);
  const expected = sign(encoded);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return UNRESOLVED;

  let payload: CookiePayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as CookiePayload;
  } catch {
    return UNRESOLVED;
  }
  if (typeof payload.r !== 'string' || typeof payload.v !== 'string' || typeof payload.t !== 'number') {
    return UNRESOLVED;
  }
  if (payload.r.length < 16 || payload.r.length > 64) return UNRESOLVED;

  const now = options.now ?? Date.now();
  const expired = payload.t + options.lifetimeDays * 86_400_000 <= now;
  const outdated = payload.v !== options.currentVersion;

  return {
    status: expired || outdated ? 'stale' : 'resolved',
    analytics: payload.a === 1,
    marketing: payload.m === 1,
    receiptId: payload.r,
    policyVersion: payload.v,
    decidedAt: payload.t,
  };
}

/**
 * Cookie attributes.
 *
 * `httpOnly` is false on purpose and only on purpose: the banner has to be able to tell,
 * before hydration finishes, whether to render at all, and reading its own decision is
 * the one thing the browser legitimately does with this cookie. It is signed, so a
 * browser that edits it loses its permission rather than gaining one. `sameSite: lax`
 * keeps it off cross-site requests, and `secure` follows the same rule as the admin
 * session cookie in src/lib/auth.ts — on in production, off for local http.
 */
export function consentCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: false,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false',
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

/** The sources a decision may be recorded under. Mirrors the CHECK in migration 0005. */
export const CONSENT_SOURCES = [
  'banner_accept_all',
  'banner_reject_all',
  'banner_save',
  'preferences_save',
  'withdrawal',
  'policy_version_change',
  'admin_record',
] as const;
export type ConsentSource = (typeof CONSENT_SOURCES)[number];

export function isConsentSource(value: unknown): value is ConsentSource {
  return typeof value === 'string' && (CONSENT_SOURCES as readonly string[]).includes(value);
}

/**
 * Which source a save should be recorded as, given what changed.
 *
 * Withdrawal is not a separate button; it is what happens when the last optional category
 * is turned off, whatever screen it was turned off on. Naming it from the outcome rather
 * than from the control means a withdrawal is always recorded as one.
 */
export function sourceFor(previous: ConsentState, next: ConsentDecisions, control: ConsentSource): ConsentSource {
  const hadSomething = previous.status === 'resolved' && (previous.analytics || previous.marketing);
  const hasNothing = !next.analytics && !next.marketing;
  if (hadSomething && hasNothing) return 'withdrawal';
  return control;
}
