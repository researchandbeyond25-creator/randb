import { isIP } from 'node:net';

/**
 * GP-07.5 — who the request actually came from.
 *
 * A forwarded header is a claim made by whoever sent the request. It is trustworthy only
 * when something you control put it there and nothing between you and it can overwrite it.
 * Before GP-07 this module trusted `TRUSTED_CLIENT_IP_HEADER` if it was set and the value
 * parsed as an IP — which is to say it trusted the client, because a client can send any
 * header it likes with any syntactically valid address inside.
 *
 * The rules now:
 *
 *   1. **Trust is opt-in and names a header.** With no `TRUSTED_CLIENT_IP_HEADER` set,
 *      nothing is read from any forwarded header and every caller gets `unknown`. A rate
 *      limit then groups all anonymous traffic together, which is the safe failure: it
 *      throttles too much rather than too little.
 *   2. **Only the hop the proxy added is read.** `X-Forwarded-For` accumulates
 *      left-to-right, with each proxy appending. The *rightmost* entry is the one added by
 *      the hop nearest this server; the leftmost is the one the original client chose. With
 *      `TRUSTED_PROXY_HOPS` set to n, the (n)th from the right is taken. The default of 1
 *      matches a single reverse proxy, which is Hostinger's shape.
 *   3. **The value is validated.** A non-address, a port suffix, an obfuscated node and
 *      anything unparseable yields `unknown` rather than being passed through into a key.
 *   4. **The address is never an identity.** The only consumers are the rate limiter,
 *      which hashes it, and the security diagnostics, which say whether trust is
 *      configured, not what the address was. GP-06's rule stands: no raw IP is stored as a
 *      visitor or a marketing identity.
 *
 * Hostinger specifics are documented rather than assumed. The shared/VPS stack puts
 * LiteSpeed or Nginx in front of the Node process, which sets `X-Forwarded-For` and
 * `X-Real-IP`; whether a further CDN sits in front of that is a deployment decision, and
 * it changes the correct hop count. `GP-07-SECURITY-HARDENING.md` records this, and the
 * production preflight reports the configuration as unverified until it has been checked
 * against a real request on the server.
 */

export type IngressTrust = {
  configured: boolean;
  header: string | null;
  hops: number;
};

export function ingressTrust(): IngressTrust {
  const header = process.env.TRUSTED_CLIENT_IP_HEADER?.trim().toLowerCase() || null;
  const hops = Number(process.env.TRUSTED_PROXY_HOPS ?? '1');
  return {
    configured: Boolean(header),
    header,
    hops: Number.isInteger(hops) && hops >= 1 && hops <= 5 ? hops : 1,
  };
}

/** Strips a port, brackets and a zone id, which `isIP` rejects but proxies do emit. */
function normalize(value: string): string {
  let candidate = value.trim();
  if (candidate.startsWith('[')) {
    const close = candidate.indexOf(']');
    if (close > 0) candidate = candidate.slice(1, close);
  } else if ((candidate.match(/:/g) ?? []).length === 1) {
    // IPv4 with a port. An IPv6 address has several colons and no port in this form.
    candidate = candidate.split(':')[0];
  }
  const zone = candidate.indexOf('%');
  if (zone > 0) candidate = candidate.slice(0, zone);
  return candidate;
}

/**
 * The client address, or `unknown`.
 *
 * `unknown` is a deliberate value rather than a null: callers key a rate-limit bucket with
 * it, and lumping untrusted traffic into one shared bucket is the conservative behaviour.
 */
export function clientIp(headers: Headers): string {
  const trust = ingressTrust();
  if (!trust.header) return 'unknown';

  const raw = headers.get(trust.header);
  if (!raw) return 'unknown';

  const parts = raw
    .split(',')
    .map((part) => normalize(part))
    .filter((part) => part.length > 0);
  if (parts.length === 0) return 'unknown';

  // Count from the right: those entries were added by the proxies, not by the caller.
  const index = parts.length - trust.hops;
  const candidate = parts[index >= 0 ? index : 0];
  return isIP(candidate) ? candidate : 'unknown';
}

/**
 * Whether a forwarded header that we do *not* trust is present.
 *
 * Reported by the security diagnostics: a forwarded header arriving when no trust is
 * configured means either that a proxy was added without telling the application, or that
 * a client is trying to spoof one. Both are worth seeing; neither changes what `clientIp`
 * returns.
 */
export function spoofableForwardingPresent(headers: Headers): boolean {
  const trust = ingressTrust();
  const candidates = ['x-forwarded-for', 'x-real-ip', 'cf-connecting-ip', 'true-client-ip', 'forwarded'];
  return candidates.some((name) => name !== trust.header && headers.get(name) !== null);
}
