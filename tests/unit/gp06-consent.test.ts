import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  UNRESOLVED,
  allows,
  consentCookieOptions,
  encodeConsentCookie,
  isConsentSource,
  needsDecision,
  newReceiptId,
  readConsentCookie,
  sourceFor,
  type ConsentDecisions,
} from '@/lib/consent/state';

/**
 * GP-06.1 — the permission engine.
 *
 * These tests are written against the rule rather than the implementation: for each one,
 * the thing being asserted is something that must never be true of this system, not a
 * detail of how the cookie happens to be encoded.
 */

const VERSION = '2026-12-15';
const OPTIONS = { currentVersion: VERSION, lifetimeDays: 180 };

function cookieFor(decisions: ConsentDecisions, overrides: { version?: string; decidedAt?: number } = {}) {
  return encodeConsentCookie({
    receiptId: newReceiptId(),
    policyVersion: overrides.version ?? VERSION,
    decisions,
    decidedAt: overrides.decidedAt,
  });
}

describe('consent defaults', () => {
  it('permits nothing optional when there is no decision', () => {
    expect(allows(UNRESOLVED, 'analytics')).toBe(false);
    expect(allows(UNRESOLVED, 'marketing')).toBe(false);
    expect(needsDecision(UNRESOLVED)).toBe(true);
  });

  it('always permits the strictly necessary category', () => {
    expect(allows(UNRESOLVED, 'strictly_necessary')).toBe(true);
  });

  it('has exactly three categories', () => {
    expect([...CATEGORIES]).toEqual(['strictly_necessary', 'analytics', 'marketing']);
  });

  it('treats a missing cookie as undecided', () => {
    expect(readConsentCookie(undefined, OPTIONS)).toEqual(UNRESOLVED);
    expect(readConsentCookie('', OPTIONS)).toEqual(UNRESOLVED);
  });
});

describe('the cookie cannot be forged', () => {
  it('rejects an unsigned value', () => {
    const payload = Buffer.from(JSON.stringify({ r: 'x'.repeat(22), v: VERSION, a: 1, m: 1, t: Date.now() })).toString(
      'base64url',
    );
    expect(readConsentCookie(payload, OPTIONS).status).toBe('unresolved');
    expect(readConsentCookie(`${payload}.not-a-signature`, OPTIONS).status).toBe('unresolved');
  });

  it('rejects a cookie whose decisions were edited after signing', () => {
    const valid = cookieFor({ analytics: false, marketing: false });
    const [encoded, signature] = valid.split('.');
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    decoded.a = 1;
    decoded.m = 1;
    const tampered = `${Buffer.from(JSON.stringify(decoded)).toString('base64url')}.${signature}`;

    const state = readConsentCookie(tampered, OPTIONS);
    expect(state.status).toBe('unresolved');
    expect(allows(state, 'analytics')).toBe(false);
    expect(allows(state, 'marketing')).toBe(false);
  });

  it('rejects a receipt id of an implausible length', () => {
    const short = encodeConsentCookie({ receiptId: 'abc', policyVersion: VERSION, decisions: { analytics: true, marketing: true } });
    expect(readConsentCookie(short, OPTIONS).status).toBe('unresolved');
  });
});

describe('a recorded decision', () => {
  it('round-trips both answers', () => {
    const state = readConsentCookie(cookieFor({ analytics: true, marketing: false }), OPTIONS);
    expect(state.status).toBe('resolved');
    expect(allows(state, 'analytics')).toBe(true);
    expect(allows(state, 'marketing')).toBe(false);
  });

  it('does not let analytics imply marketing, or marketing imply analytics', () => {
    const analyticsOnly = readConsentCookie(cookieFor({ analytics: true, marketing: false }), OPTIONS);
    expect(allows(analyticsOnly, 'marketing')).toBe(false);

    const marketingOnly = readConsentCookie(cookieFor({ analytics: false, marketing: true }), OPTIONS);
    expect(allows(marketingOnly, 'analytics')).toBe(false);
  });

  it('remembers a refusal, and a refusal permits nothing', () => {
    const state = readConsentCookie(cookieFor({ analytics: false, marketing: false }), OPTIONS);
    // Resolved, so the banner stops asking — the visitor said no and that answer stands.
    expect(state.status).toBe('resolved');
    expect(needsDecision(state)).toBe(false);
    expect(allows(state, 'analytics')).toBe(false);
    expect(allows(state, 'marketing')).toBe(false);
  });
});

describe('a decision that no longer applies', () => {
  it('goes stale when the policy version moves on, and permits nothing meanwhile', () => {
    const state = readConsentCookie(cookieFor({ analytics: true, marketing: true }, { version: '2026-01-01' }), OPTIONS);
    expect(state.status).toBe('stale');
    expect(allows(state, 'analytics')).toBe(false);
    expect(allows(state, 'marketing')).toBe(false);
    expect(needsDecision(state)).toBe(true);
  });

  it('goes stale when it has expired', () => {
    const old = Date.now() - 200 * 86_400_000;
    const state = readConsentCookie(cookieFor({ analytics: true, marketing: true }, { decidedAt: old }), OPTIONS);
    expect(state.status).toBe('stale');
    expect(allows(state, 'analytics')).toBe(false);
  });

  it('keeps the receipt id so the earlier record can be superseded rather than duplicated', () => {
    const state = readConsentCookie(cookieFor({ analytics: true, marketing: true }, { version: 'older' }), OPTIONS);
    expect(state.receiptId).toMatch(/^[\w-]{16,64}$/);
  });
});

describe('withdrawal', () => {
  const resolvedWith = (decisions: ConsentDecisions) => readConsentCookie(cookieFor(decisions), OPTIONS);

  it('is recorded as a withdrawal when the last permission is turned off', () => {
    const previous = resolvedWith({ analytics: true, marketing: false });
    expect(sourceFor(previous, { analytics: false, marketing: false }, 'preferences_save')).toBe('withdrawal');
  });

  it('is not a withdrawal when something is still permitted', () => {
    const previous = resolvedWith({ analytics: true, marketing: true });
    expect(sourceFor(previous, { analytics: true, marketing: false }, 'preferences_save')).toBe('preferences_save');
  });

  it('is not a withdrawal when nothing was permitted in the first place', () => {
    expect(sourceFor(UNRESOLVED, { analytics: false, marketing: false }, 'banner_reject_all')).toBe('banner_reject_all');
  });
});

describe('the cookie itself', () => {
  it('is scoped to this site and not sent cross-site', () => {
    const options = consentCookieOptions(180 * 86_400);
    expect(options.sameSite).toBe('lax');
    expect(options.path).toBe('/');
    expect(options.maxAge).toBe(15_552_000);
  });

  it('carries nothing but the decision', () => {
    const raw = encodeConsentCookie({
      receiptId: newReceiptId(),
      policyVersion: VERSION,
      decisions: { analytics: true, marketing: true },
    });
    const decoded = JSON.parse(Buffer.from(raw.split('.')[0], 'base64url').toString('utf8'));
    // r, v, a, m, t — and nothing that identifies a person.
    expect(Object.keys(decoded).sort()).toEqual(['a', 'm', 'r', 't', 'v']);
  });

  it('issues a different receipt every time', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newReceiptId()));
    expect(ids.size).toBe(50);
  });
});

describe('recorded sources', () => {
  it('accepts only the vocabulary the database allows', () => {
    expect(isConsentSource('banner_accept_all')).toBe(true);
    expect(isConsentSource('withdrawal')).toBe(true);
    expect(isConsentSource('implied_by_browsing')).toBe(false);
    expect(isConsentSource('scroll')).toBe(false);
    expect(isConsentSource('banner_dismissed')).toBe(false);
  });
});
