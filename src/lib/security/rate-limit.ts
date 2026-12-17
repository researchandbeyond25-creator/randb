import crypto from 'node:crypto';
import { query, queryOne } from '../db';

/**
 * GP-07.5 — a rate limiter shared by every process.
 *
 * The GP-03 limiter was a `Map` in one Node process. That is honest on a single instance
 * and wrong everywhere else: two instances mean two independent allowances, and a restart
 * forgives every attacker. This one counts in PostgreSQL, which the deployment already
 * has, rather than introducing Redis for one counter.
 *
 * How it stays correct under concurrency: the window start is part of the primary key, and
 * the increment is a single `INSERT ... ON CONFLICT DO UPDATE ... RETURNING count`. The
 * row lock taken by that statement serialises concurrent increments, so two requests
 * arriving together are counted as two. There is no read-then-write anywhere in this file,
 * which is the mistake that makes most database-backed limiters leak at the boundary.
 *
 * **Fail-closed, with one exception.** A database error on a *sensitive* bucket (login,
 * an admin write) denies the request: an authentication endpoint with its limiter down is
 * exactly when it needs one. On a public telemetry bucket the request is allowed, because
 * refusing a consented analytics beacon for a database blip would break the page for no
 * security benefit. Each caller declares which it is.
 *
 * **No address is stored.** The bucket key is a truncated SHA-256 of scope plus
 * identifier. It cannot be reversed into a visitor, it is not usable for marketing, and it
 * satisfies the GP-06 rule that a raw IP is never an identity.
 */

export type RateLimitScope =
  | 'login_ip'
  | 'login_email'
  | 'inquiry'
  | 'consent'
  | 'analytics'
  | 'comms_send'
  | 'admin_write';

export type RateLimitRule = {
  limit: number;
  windowMs: number;
  /** Deny the request when the limiter itself fails. */
  failClosed: boolean;
};

/**
 * The limits, in one place rather than scattered across the routes that apply them.
 *
 * The numbers are unchanged from GP-03 where one existed, so this is a change of mechanism
 * and not a silent change of policy; the two admin-side scopes are new.
 */
export const RATE_LIMITS: Record<RateLimitScope, RateLimitRule> = {
  login_ip: { limit: 30, windowMs: 10 * 60 * 1000, failClosed: true },
  login_email: { limit: 8, windowMs: 10 * 60 * 1000, failClosed: true },
  inquiry: { limit: 5, windowMs: 10 * 60 * 1000, failClosed: true },
  consent: { limit: 20, windowMs: 10 * 60 * 1000, failClosed: false },
  analytics: { limit: 120, windowMs: 10 * 60 * 1000, failClosed: false },
  comms_send: { limit: 20, windowMs: 60 * 60 * 1000, failClosed: true },
  admin_write: { limit: 300, windowMs: 10 * 60 * 1000, failClosed: true },
};

/** `scope:hash` — the shape migration 0011's CHECK constraint requires. */
function bucketKey(scope: RateLimitScope, identifier: string): string {
  const digest = crypto.createHash('sha256').update(`${scope}|${identifier}`).digest('hex').slice(0, 32);
  return `${scope}:${digest}`;
}

export type RateLimitResult = {
  allowed: boolean;
  count: number;
  limit: number;
  /** When the current window ends, so a caller can send Retry-After. */
  resetAt: Date;
  /** True when the decision came from a limiter failure rather than from a count. */
  degraded: boolean;
};

/**
 * Counts one attempt and says whether it is allowed.
 *
 * Windows are fixed, aligned to the epoch: `floor(now / windowMs) * windowMs`. A fixed
 * window lets a burst straddle a boundary, which a sliding window would not — accepted
 * deliberately, because the alternative is either a row per request or an approximation,
 * and both cost more than this threat warrants. The limits are an abuse brake, not a
 * quota.
 */
export async function consume(scope: RateLimitScope, identifier: string): Promise<RateLimitResult> {
  const rule = RATE_LIMITS[scope];
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / rule.windowMs) * rule.windowMs);
  const expiresAt = new Date(windowStart.getTime() + rule.windowMs);

  try {
    const row = await queryOne<{ count: number }>(
      `INSERT INTO rate_limit_buckets (bucket_key, window_start, scope, count, expires_at)
       VALUES ($1, $2, $3, 1, $4)
       ON CONFLICT (bucket_key, window_start)
       DO UPDATE SET count = rate_limit_buckets.count + 1
       RETURNING count`,
      [bucketKey(scope, identifier), windowStart, scope, expiresAt],
    );
    const count = row?.count ?? 1;
    return { allowed: count <= rule.limit, count, limit: rule.limit, resetAt: expiresAt, degraded: false };
  } catch (error) {
    console.error(`[rate-limit] ${scope} bucket unavailable:`, error instanceof Error ? error.message : 'unknown');
    return {
      allowed: !rule.failClosed,
      count: 0,
      limit: rule.limit,
      resetAt: expiresAt,
      degraded: true,
    };
  }
}

/** Convenience for the common `if (!allowed) refuse()` shape. */
export async function allow(scope: RateLimitScope, identifier: string): Promise<boolean> {
  return (await consume(scope, identifier)).allowed;
}

/*
 * Expired buckets are removed by `scripts/retention.mjs`, which owns every bounded
 * deletion in this system and is the only place a row is ever deleted on age. There is
 * deliberately no sweep function here: a second deletion path would be a second thing to
 * reason about, and the table holds at most one row per active bucket per window, so an
 * unswept table is small. Nothing in this release runs on a timer, and the retention
 * screen says so rather than implying a scheduler exists.
 */

/** For the security diagnostics: how much the limiter is currently holding. */
export async function rateLimitState(): Promise<{ active: number; expired: number; scopes: string[] }> {
  const row = await queryOne<{ active: number; expired: number }>(
    `SELECT COUNT(*) FILTER (WHERE expires_at >= now())::int AS active,
            COUNT(*) FILTER (WHERE expires_at <  now())::int AS expired
       FROM rate_limit_buckets`,
  );
  const scopes = await query<{ scope: string }>(
    'SELECT DISTINCT scope FROM rate_limit_buckets WHERE expires_at >= now() ORDER BY scope',
  );
  return { active: row?.active ?? 0, expired: row?.expired ?? 0, scopes: scopes.map((s) => s.scope) };
}
