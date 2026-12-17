/**
 * Superseded by `src/lib/security/rate-limit.ts` and `src/lib/security/ingress.ts`.
 *
 * This file held a per-process `Map` limiter and a client-IP reader that trusted any
 * forwarded header named in the environment. GP-07.5 replaced both:
 *
 *   * counting moved to PostgreSQL, so two instances share one allowance and a restart
 *     does not forgive an attacker — see `consume()` and `allow()` in
 *     `security/rate-limit.ts`;
 *   * client-IP resolution now reads only the hop a trusted proxy added, and returns
 *     `unknown` when no trust is configured — see `clientIp()` in `security/ingress.ts`.
 *
 * The implementation is deliberately **not** kept here. Two limiters in one codebase is
 * how a caller ends up counting against a bucket nobody else is checking; the re-exports
 * below keep any stray import working while pointing at the single live mechanism.
 *
 * @deprecated Import from `@/lib/security/rate-limit` or `@/lib/security/ingress`.
 */
export { clientIp } from './security/ingress';
export { allow, consume, RATE_LIMITS, type RateLimitScope } from './security/rate-limit';
