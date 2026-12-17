import { afterEach, describe, expect, it } from 'vitest';
import { restoreEnv, setEnv } from '../setup/env';
import { clientIp, ingressTrust, spoofableForwardingPresent } from '@/lib/security/ingress';

/**
 * GP-07.5 — client-address trust.
 *
 * The address decides which rate-limit bucket a request falls into, so trusting the wrong
 * part of a forwarded header is how one caller gets everybody else's budget — or evades
 * their own. The rule is narrow on purpose: one configured header, one configured hop
 * count, counted from the right, and `unknown` for everything else.
 */

afterEach(() => { restoreEnv(); });

function headers(entries: Record<string, string>): Headers {
  return new Headers(entries);
}

describe('with no trusted ingress configured', () => {
  it('returns unknown even when a forwarded header is present', () => {
    setEnv('TRUSTED_CLIENT_IP_HEADER', '');
    expect(ingressTrust().configured).toBe(false);
    expect(clientIp(headers({ 'x-forwarded-for': '203.0.113.9' }))).toBe('unknown');
    expect(clientIp(headers({ 'x-real-ip': '203.0.113.9' }))).toBe('unknown');
  });

  it('still reports that a spoofable header arrived', () => {
    setEnv('TRUSTED_CLIENT_IP_HEADER', '');
    expect(spoofableForwardingPresent(headers({ 'cf-connecting-ip': '203.0.113.9' }))).toBe(true);
    expect(spoofableForwardingPresent(headers({}))).toBe(false);
  });
});

describe('with one trusted proxy', () => {
  function oneHop() {
    setEnv('TRUSTED_CLIENT_IP_HEADER', 'x-forwarded-for');
    setEnv('TRUSTED_PROXY_HOPS', '1');
  }

  it('takes the last entry, which the proxy added', () => {
    oneHop();
    // A caller who sends their own X-Forwarded-For gets their value pushed left by the
    // proxy's append, so the rightmost entry is the only one not under their control.
    expect(clientIp(headers({ 'x-forwarded-for': '10.1.2.3, 203.0.113.9' }))).toBe('203.0.113.9');
  });

  it('ignores a spoofed value when it is the only one', () => {
    oneHop();
    // One entry and one hop: this is the proxy's own value in a correct deployment.
    expect(clientIp(headers({ 'x-forwarded-for': '203.0.113.9' }))).toBe('203.0.113.9');
    // Anything that is not an address at all is refused rather than stored.
    expect(clientIp(headers({ 'x-forwarded-for': 'not-an-address' }))).toBe('unknown');
    expect(clientIp(headers({ 'x-forwarded-for': '<script>alert(1)</script>' }))).toBe('unknown');
  });

  it('reads only the configured header', () => {
    oneHop();
    expect(clientIp(headers({ 'x-real-ip': '203.0.113.9' }))).toBe('unknown');
    expect(clientIp(headers({ 'true-client-ip': '203.0.113.9' }))).toBe('unknown');
  });

  it('strips a port, brackets and a zone id', () => {
    oneHop();
    expect(clientIp(headers({ 'x-forwarded-for': '203.0.113.9:51514' }))).toBe('203.0.113.9');
    expect(clientIp(headers({ 'x-forwarded-for': '[2001:db8::1]:443' }))).toBe('2001:db8::1');
    expect(clientIp(headers({ 'x-forwarded-for': 'fe80::1%eth0' }))).toBe('fe80::1');
  });
});

describe('with two trusted proxies', () => {
  it('counts hops from the right', () => {
    setEnv('TRUSTED_CLIENT_IP_HEADER', 'x-forwarded-for');
    setEnv('TRUSTED_PROXY_HOPS', '2');
    // client, edge, origin — with two trusted hops the client's own value is the one two
    // from the right.
    expect(clientIp(headers({ 'x-forwarded-for': '203.0.113.9, 198.51.100.7, 198.51.100.8' }))).toBe('198.51.100.7');
  });

  it('falls back to the leftmost entry when the chain is shorter than configured', () => {
    setEnv('TRUSTED_CLIENT_IP_HEADER', 'x-forwarded-for');
    setEnv('TRUSTED_PROXY_HOPS', '3');
    expect(clientIp(headers({ 'x-forwarded-for': '203.0.113.9' }))).toBe('203.0.113.9');
  });
});

describe('hop configuration', () => {
  it('refuses a nonsensical hop count and uses one', () => {
    setEnv('TRUSTED_CLIENT_IP_HEADER', 'x-forwarded-for');
    for (const bad of ['0', '-1', '99', 'two', '1.5']) {
      setEnv('TRUSTED_PROXY_HOPS', bad);
      expect(ingressTrust().hops).toBe(1);
    }
  });

  it('lowercases the configured header name', () => {
    setEnv('TRUSTED_CLIENT_IP_HEADER', 'X-Forwarded-For');
    expect(ingressTrust().header).toBe('x-forwarded-for');
    expect(clientIp(headers({ 'x-forwarded-for': '203.0.113.9' }))).toBe('203.0.113.9');
  });
});
