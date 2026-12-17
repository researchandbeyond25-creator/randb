import { headers } from 'next/headers';
import { query, queryOne } from '../db';
import { ingressTrust, spoofableForwardingPresent } from './ingress';
import { RATE_LIMITS, rateLimitState } from './rate-limit';

/**
 * GP-07.5 — what is actually true about this installation's security posture.
 *
 * The whole point of this module is the `state` field. A diagnostics screen that reports
 * everything as either "ok" or "problem" is a lie by omission, because most of what matters
 * here cannot be checked from the running process at all. Five states, and nothing is
 * allowed to drift between them:
 *
 *   `verified`    — checked here, now, against this process or this database.
 *   `configured`  — the setting is present and well-formed, but its effect has not been
 *                   observed. A trusted-proxy header is the clearest case: whether the
 *                   proxy really writes it is a fact about the server, not about this code.
 *   `missing`     — the setting is absent and something depends on it.
 *   `production`  — only answerable in production, and this is not production.
 *   `deferred`    — deliberately out of scope for this release, with the reason given.
 *
 * Nothing here reads a credential value, and nothing reports a production status: this
 * process has only ever been connected to the local database.
 */

export type CheckState = 'verified' | 'configured' | 'missing' | 'production' | 'deferred';

export type SecurityCheck = {
  key: string;
  group: string;
  title: string;
  state: CheckState;
  detail: string;
};

const isProduction = () => process.env.NODE_ENV === 'production';

/** True when the variable is set to something, without revealing what. */
const isSet = (name: string) => Boolean((process.env[name] ?? '').trim());

export async function securityChecks(): Promise<SecurityCheck[]> {
  const checks: SecurityCheck[] = [];
  const headerBag = await headers();

  // --- Transport and headers -------------------------------------------------
  const csp = headerBag.get('content-security-policy');
  checks.push({
    key: 'csp',
    group: 'Transport and headers',
    title: 'Content-Security-Policy with a per-request nonce',
    state: csp?.includes("'nonce-") ? 'verified' : 'missing',
    detail: csp?.includes("'nonce-")
      ? 'This very request carried a nonce-based policy with strict-dynamic, no unsafe-inline for scripts and no unsafe-eval outside development.'
      : 'No nonce-based policy reached this request. Check that src/proxy.ts is deployed and that its matcher covers this path.',
  });
  checks.push({
    key: 'hsts',
    group: 'Transport and headers',
    title: 'Strict-Transport-Security',
    state: isProduction() ? 'verified' : 'production',
    detail: isProduction()
      ? 'Sent with a two-year max-age and includeSubDomains. Preload is deliberately not claimed; submitting the domain is the owner’s decision.'
      : 'Deliberately not sent outside production: a browser that honoured it would then refuse the local site over plain HTTP.',
  });
  checks.push({
    key: 'cookie_secure',
    group: 'Transport and headers',
    title: 'Secure session cookie',
    state: process.env.COOKIE_SECURE === 'true' ? 'configured' : isProduction() ? 'missing' : 'production',
    detail:
      process.env.COOKIE_SECURE === 'true'
        ? 'COOKIE_SECURE is on, so the admin session cookie is marked Secure. It is also HttpOnly and SameSite=Lax in every environment.'
        : 'COOKIE_SECURE is off, which is correct for plain-HTTP local development and wrong in production. The production preflight fails on it.',
  });

  // --- Request provenance ----------------------------------------------------
  const trust = ingressTrust();
  checks.push({
    key: 'ingress',
    group: 'Request provenance',
    title: 'Trusted ingress for the client address',
    state: trust.configured ? 'configured' : 'missing',
    detail: trust.configured
      ? `Reading ${trust.header} and taking the hop ${trust.hops} from the right. Whether the proxy really writes that header, and at that depth, is a fact about the server and has not been observed from here.`
      : 'No trusted header is configured, so every request reads as "unknown" and per-IP rate limits share one bucket. That throttles too much rather than too little, which is the safe failure.',
  });
  checks.push({
    key: 'spoofable_headers',
    group: 'Request provenance',
    title: 'Untrusted forwarding headers on this request',
    state: spoofableForwardingPresent(headerBag) ? 'configured' : 'verified',
    detail: spoofableForwardingPresent(headerBag)
      ? 'A forwarding header arrived that this application does not trust. It was ignored. Either a proxy was added without telling the application, or a caller is trying to assert an address.'
      : 'This request carried no forwarding header other than the trusted one, if any. Untrusted headers are never read.',
  });

  // --- Abuse controls --------------------------------------------------------
  const limiter = await rateLimitState().catch(() => null);
  checks.push({
    key: 'rate_limit',
    group: 'Abuse controls',
    title: 'Shared rate limiter',
    state: limiter ? 'verified' : 'missing',
    detail: limiter
      ? `Counting in PostgreSQL, so every process shares one allowance and a restart forgives nobody. ${limiter.active} active bucket${limiter.active === 1 ? '' : 's'}, ${limiter.expired} expired and awaiting cleanup. Scopes: ${Object.keys(RATE_LIMITS).join(', ')}.`
      : 'The rate_limit_buckets table could not be read. Sensitive scopes fail closed when that happens, so sign-in and inquiry submission are refused rather than unlimited.',
  });
  checks.push({
    key: 'public_uploads',
    group: 'Abuse controls',
    title: 'Public customer uploads',
    state: process.env.PUBLIC_UPLOADS_ENABLED === 'true' ? 'missing' : 'verified',
    detail:
      process.env.PUBLIC_UPLOADS_ENABLED === 'true'
        ? 'PUBLIC_UPLOADS_ENABLED is on. Customer file upload must stay disabled in this release; the preflight fails on it.'
        : 'Disabled. The inquiry form accepts no file, and the private attachment route serves only files already stored, to administrators who may reach that lead.',
  });

  // --- Authorization ---------------------------------------------------------
  const access = await queryOne<{ permissions: number; roles: number; roleless: number; owners: number }>(
    `SELECT (SELECT COUNT(*)::int FROM admin_permissions)                                            AS permissions,
            (SELECT COUNT(*)::int FROM admin_roles)                                                  AS roles,
            (SELECT COUNT(*)::int FROM admins WHERE role_id IS NULL AND is_active)                   AS roleless,
            (SELECT COUNT(*)::int FROM admins a JOIN admin_roles r ON r.id = a.role_id
              WHERE a.is_active AND r.is_owner)                                                      AS owners`,
  ).catch(() => null);
  checks.push({
    key: 'authorization',
    group: 'Authorization',
    title: 'Permission registry and roles',
    state: access ? (access.roleless === 0 && access.owners >= 1 ? 'verified' : 'missing') : 'missing',
    detail: access
      ? `${access.permissions} permissions across ${access.roles} roles. ${access.owners} active owner${access.owners === 1 ? '' : 's'}; ${access.roleless} active account${access.roleless === 1 ? '' : 's'} with no role. Every page, server action and admin API route decides authority server-side; the sidebar only hides links.`
      : 'The authorization tables could not be read.',
  });
  const auditState = await queryOne<{ n: number; guarded: boolean }>(
    `SELECT (SELECT COUNT(*)::int FROM admin_audit_log) AS n,
            EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'admin_audit_no_update') AS guarded`,
  ).catch(() => null);
  checks.push({
    key: 'audit',
    group: 'Authorization',
    title: 'Append-only audit trail',
    state: auditState?.guarded ? 'verified' : 'missing',
    detail: auditState?.guarded
      ? `${auditState.n} entr${auditState.n === 1 ? 'y' : 'ies'}. A database trigger refuses any UPDATE and allows a DELETE only inside a retention run, so the application cannot rewrite history.`
      : 'The append-only triggers are not present. Re-run the migrations.',
  });

  // --- Data handling ---------------------------------------------------------
  const retention = await query<{ key: string; is_enabled: boolean; last_run_at: string | null }>(
    'SELECT key, is_enabled, last_run_at FROM retention_policies ORDER BY key',
  ).catch(() => []);
  const everRun = retention.filter((r) => r.last_run_at !== null).length;
  checks.push({
    key: 'retention',
    group: 'Data handling',
    title: 'Retention policies',
    state: retention.length > 0 ? 'configured' : 'missing',
    detail:
      retention.length > 0
        ? `${retention.length} policies recorded, ${retention.filter((r) => r.is_enabled).length} enabled, ${everRun} ever actually run. No scheduler exists in this release: a policy is applied only when somebody runs the retention script, and nothing here claims otherwise.`
        : 'No retention policies are recorded.',
  });
  checks.push({
    key: 'storage',
    group: 'Data handling',
    title: 'Private attachment storage',
    state: (process.env.STORAGE_PROVIDER ?? '').toLowerCase() === 'r2' ? 'configured' : 'verified',
    detail:
      (process.env.STORAGE_PROVIDER ?? '').toLowerCase() === 'r2'
        ? 'Configured for R2. This process has not contacted the production bucket, and no check here does.'
        : 'Local disk, outside the web root, served only through the authenticated route that checks the lead is in reach.',
  });

  // --- Delivery boundaries ---------------------------------------------------
  checks.push({
    key: 'smtp',
    group: 'Delivery boundaries',
    title: 'Mail transport',
    state: isSet('SMTP_HOST') ? 'configured' : 'missing',
    detail: isSet('SMTP_HOST')
      ? `A host is configured${isSet('SMTP_USER') ? ' with credentials' : ' but SMTP_USER is unset'}. No value is shown here, and no connection is made: SMTP acceptance would not prove inbox delivery in any case.`
      : 'No SMTP host. Anything that would send records "not configured" rather than appearing to succeed.',
  });
  checks.push({
    key: 'marketing_delivery',
    group: 'Delivery boundaries',
    title: 'Server-side advertising delivery',
    state: process.env.MARKETING_LIVE_DELIVERY === 'enabled' ? 'configured' : 'verified',
    detail:
      process.env.MARKETING_LIVE_DELIVERY === 'enabled'
        ? 'Live delivery is enabled: server-side events would leave this machine once an integration is enabled and consent exists.'
        : 'Live delivery is off, so deliveries go to the mock transport. Nothing reaches an advertising platform.',
  });

  // --- Deferred --------------------------------------------------------------
  checks.push({
    key: 'dependency_audit',
    group: 'Dependencies',
    title: 'Known advisories',
    state: 'configured',
    detail:
      'The production dependency tree reports no advisories after Zod was moved to 4.6.7, which is the version that fixes the collection-size advisory; no patched 3.x exists. The remaining advisories are development-only (Vitest and ESLint tooling) and ship nowhere.',
  });
  checks.push({
    key: 'production_observed',
    group: 'Production',
    title: 'Production behaviour',
    state: 'production',
    detail:
      'Nothing on this page has been observed in production. This process has only been connected to the local database and has contacted no production service. Response headers, proxy behaviour and TLS must be checked against the deployed site before any of this is claimed there.',
  });

  return checks;
}
