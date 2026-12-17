# GP-07 — Security hardening

**Batch:** GP-07, Campaign Ready Release v1.0, Batch 7. **Module:** GP-17 (security portion).
**Date:** 2026-12-17. **Local development only.** No production infrastructure was contacted
and no credential was rotated.

---

## 1. The Zod advisory

**Resolved by upgrading, not by suppressing a scanner.**

The installed version was 3.x. The advisory was investigated against the lockfile and against
this project's actual usage — `src/lib/validation.ts`, which uses `z.object`, `z.enum`,
`safeParse` and `.issues`. Zod 4.6.7 is installed. The migration touched exactly two call
sites: `z.enum(values, { errorMap: () => ({ message: m }) })` became
`z.enum(values, { error: () => m })`. `.issues` was already the property used by
`firstErrors`, so no error-shape change was needed.

Verification: `npx tsc` clean, full unit suite passing on the new version,
`npm audit --omit=dev` reports **0 vulnerabilities**.

### The development advisories — resolved in the acceptance phase

`npm audit` had reported five further advisories, all reachable only through development
dependencies: `vitest`, `@vitest/coverage-v8`, `@vitest/mocker`, and `cross-spawn` and
`minimatch` reached through eslint. During GP-07 they could not be installed — npm's arborist
crashed with `Cannot read properties of null (reading 'edgesOut')` — and they were recorded as
**unresolved**, deliberately, rather than as mitigated.

They are now closed:

| Package | Advisories | How it was closed |
| --- | --- | --- |
| `cross-spawn` | GHSA-ghv9-86vm-4v8m (critical), GHSA-m6qr-m48x-3xhh (high), GHSA-w3gc-668g-rf8f (high) | `npm audit fix`, no major change |
| `minimatch` | GHSA-3924-r96c-gp9w (low) | `npm audit fix`, no major change |
| `vitest`, `@vitest/mocker`, `@vitest/coverage-v8` | GHSA-5xrq-8626-4rwp (critical), GHSA-82fw-gwwq-j7x9 (moderate), GHSA-qxg6-89mg-rqv8 (moderate) | the exact pin moved 4.0.18 → **4.1.12**, a reviewed minor upgrade inside v4 — never `npm audit fix --force` |

The arborist crash was cleared by removing the stale `node_modules/.package-lock.json` that
the earlier interrupted `audit fix` had left behind, then installing the two pins explicitly.

**`npm audit` now reports 0 vulnerabilities with development dependencies included**, and
`npm audit --omit=dev` is also 0. The whole unit and integration suite was rerun on
vitest 4.1.12 — 27 files, 385 tests, all passing — because a test runner upgrade that is not
re-verified is a different kind of risk.

For the record, the exposure these three vitest advisories actually carried here: the UI
server advisory requires `vitest --ui`, which this project never runs; the mocker advisories
require running untrusted test code or an attacker-supplied manual mock. None of the five
packages has ever shipped in the production bundle, which is why `--omit=dev` was 0 throughout.

---

## 2. Client address and proxy trust

`src/lib/security/ingress.ts`. Previously the application read `X-Forwarded-For` whenever it
was present, which any caller can set.

Now: **nothing is trusted unless it is configured.**

```
TRUSTED_CLIENT_IP_HEADER   the one header to read, e.g. x-forwarded-for
TRUSTED_PROXY_HOPS         how many proxies append to it (1–5, default 1)
```

* With no header configured, `clientIp` returns `'unknown'` even when a forwarded header is
  present.
* Only the configured header is read. `x-real-ip`, `cf-connecting-ip` and `true-client-ip`
  are ignored unless one of them *is* the configured header.
* The address is taken **from the right**, at the configured hop count: those entries were
  added by the proxies, not by the caller. A caller's own forwarded value is pushed left by
  the proxy's append, so the rightmost entry is the only one not under their control.
* A port, brackets and an IPv6 zone id are stripped; anything that is not then a valid IP
  address yields `'unknown'`.
* `'unknown'` is a deliberate value, not a null: callers key a rate-limit bucket with it, so
  untrusted traffic shares one conservative bucket.

`spoofableForwardingPresent` reports a forwarded header arriving when no trust is configured.
That means either a proxy was added without telling the application, or a client is trying to
spoof one. Both are worth seeing on the diagnostics screen; neither changes what `clientIp`
returns.

**An IP address is never a marketing identity.** It is used for abuse prevention, and the
privacy policy says exactly that. Nothing in the analytics or marketing layer receives it.

### Hostinger

The shared/VPS stack puts LiteSpeed or Nginx in front of the Node process, which sets
`X-Forwarded-For` and `X-Real-IP`. Whether a further CDN sits in front of that is a
deployment decision and changes the correct hop count. **This has not been verified against a
real request on the server**; the production preflight reports the configuration as
*configured, unverified* until it has been.

Covered by `tests/security/gp07-ingress.test.ts` (10 tests).

---

## 3. Rate limiting

`src/lib/security/rate-limit.ts`. Replaces the per-process in-memory limiter, which counted
separately in every Node process and reset on every restart.

PostgreSQL-backed, `rate_limit_buckets` (migration 0011), primary key
`(bucket_key, window_start)`. One atomic statement does the whole thing:

```sql
INSERT INTO rate_limit_buckets (bucket_key, window_start, scope, count, expires_at)
VALUES ($1, $2, $3, 1, $4)
ON CONFLICT (bucket_key, window_start) DO UPDATE SET count = rate_limit_buckets.count + 1
RETURNING count
```

Concurrency-safe by construction: the conflict is resolved by the database, so two instances
counting the same caller cannot both read "1".

| Scope | Limit | Window | On limiter failure |
| --- | --- | --- | --- |
| `login_ip` | 30 | 10 min | **fail closed** |
| `login_email` | 8 | 10 min | **fail closed** |
| `inquiry` | 5 | 10 min | **fail closed** |
| `consent` | 20 | 10 min | fail open |
| `analytics` | 120 | 10 min | fail open |
| `comms_send` | 20 | 60 min | **fail closed** |
| `admin_write` | 300 | 10 min | **fail closed** |

Consent and analytics fail open deliberately: refusing a consent decision because a limiter
is unavailable would leave a visitor unable to decline, which is worse than the abuse the
limit prevents.

**No IP address is stored.** `bucket_key` is `scope:` plus a truncated SHA-256 of the scope
and identifier, and migration 0011's CHECK enforces that shape, so a raw address cannot be
written into the column even by mistake.

Storage is bounded: at most one row per active bucket per window. Expired rows are removed by
`scripts/retention.mjs`, which owns every age-based deletion in this system. There is
deliberately no second sweep path, and **no scheduler** — the retention screen says so rather
than implying one exists.

**Verified across independent processes, under simultaneous load.** Two `next start`
processes were run against one disposable namespace on ports 3201 and 3202, and fourteen
POSTs to `/api/inquiries` were fired at once, alternating between them:

| | Result |
| --- | --- |
| Passed the limiter | **5** — then refused by validation, which is the limit exactly |
| Refused with 429 | **9**, split 3 on one process and 6 on the other |
| Bucket rows created | **1**, `scope=inquiry`, `count=14`, one window |
| Inquiry rows created | **0** — the limiter runs before the body is parsed |

One bucket, one count, two processes: the limit is the installation's, not each process's.
A per-process limiter would have allowed ten.

**A spoofed forwarding header buys nothing.** The same two-process harness was rerun twice
with every one of the fourteen requests carrying a different forged client address:

| Phase | Configuration | Forged headers sent | Result |
| --- | --- | --- | --- |
| A | no trusted ingress (the local default) | `X-Forwarded-For` and `X-Real-IP`, a different `203.0.113.x` on every request | **1** bucket, `count=14`, 5 passed the limiter, **9** refused with 429, 0 inquiry rows |
| B | `TRUSTED_CLIENT_IP_HEADER=x-forwarded-for`, `TRUSTED_PROXY_HOPS=1` | a forged chain `203.0.113.x, 198.51.100.7` — a different first entry, a constant last entry | **1** bucket, `count=14`, 5 passed the limiter, **9** refused with 429, 0 inquiry rows |

Phase A is the case that matters locally: fourteen "different clients" shared one bucket,
because an unconfigured installation reads no forwarded header at all. Phase B is the
production shape: the implementation counts hops from the right, so the entry a real proxy
appends decides the identity and the attacker-controlled prefix is ignored. Fourteen separate
buckets in either phase would have meant the limiter could be bypassed by a header.

This has **not** been verified on production infrastructure, and the figure that would
change there is the bucket key, which depends on the trusted-ingress configuration below.

---

## 4. Response headers and CSP

The policy is built per request in `src/proxy.ts` (Next 16's proxy file convention; the
former middleware).

```
default-src 'self'
script-src  'self' 'nonce-<per request>' 'strict-dynamic'      (+ 'unsafe-eval' in dev only)
style-src   'self' 'unsafe-inline'
img-src     'self' data: <vendor origins>
connect-src 'self' <vendor origins>
frame-ancestors 'self'
form-action 'self'
base-uri 'self'
object-src 'none'
upgrade-insecure-requests                                       (production only)
```

* **No `unsafe-inline` for scripts, and no `unsafe-eval` in production.** The nonce is how
  the framework's own scripts and the consent boot script run; `strict-dynamic` covers the
  scripts those load.
* `style-src` keeps `'unsafe-inline'` because style **attributes** cannot carry a nonce, and
  the admin kit uses them for token-driven colours. This is documented in the proxy rather
  than quietly accepted.
* Vendor origins appear in `img-src` and `connect-src` **only** — never in `script-src`.
* The static CSP that `next.config.mjs` used to send was **removed**: two policies are
  enforced as an intersection, and the weaker-looking one would have masked the nonce policy.
* The nonce requires dynamic rendering, which is why the six legal pages carry
  `dynamic = 'force-dynamic'`.

Other headers, in `next.config.mjs`:

| Header | Value |
| --- | --- |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` — **production only** |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | camera, microphone, geolocation, payment, USB, serial, HID, MIDI, and interest-cohort all denied |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `X-DNS-Prefetch-Control` | `off` |
| `X-Frame-Options` | `SAMEORIGIN` (with `frame-ancestors` as the modern control) |
| `X-Robots-Tag` | `noindex, nofollow`, on the admin routes only |

Verified on dev: a fresh nonce per request on `/en`, `/en/cookies` and `/admin/login`; 22
script tags on `/en`, all 22 carrying a nonce; HSTS correctly **absent** in development.

**Verified again on the production build** (`next start`, `NODE_ENV=production`, the
acceptance phase's final build), by reading the actual responses:

* `/en` → 200, `/admin` → 307 to `/admin/login` carrying `X-Robots-Tag: noindex, nofollow`,
  `/api/consent` → 200. Every one of the three carried the full header set.
* `script-src 'self' 'nonce-…' 'strict-dynamic'` — **no `unsafe-inline`, no `unsafe-eval`**,
  `object-src 'none'`, `frame-ancestors 'self'`, `form-action 'self'`, `base-uri 'self'`,
  `upgrade-insecure-requests` present.
* `Strict-Transport-Security: max-age=63072000; includeSubDomains` — present here, because
  this build runs as production.
* **16 of 16 script tags on `/en` carried that request's nonce**, none was without one, and
  the nonce differed between two consecutive requests.
* `form-action 'self'` is also what stops a page of ours from posting a form elsewhere; the
  cross-origin check below is about the other direction.

A cross-origin POST carrying a **valid administrator session** was sent to a server-action
route inside a disposable namespace: the application refused it and the target row's
`updated_at` was unchanged. That check lives in `tests/e2e/gp07-authorization.spec.ts`, so it
runs against the application rather than against this document.

The GP-06 consent-controlled runtime still works under this policy: nothing optional loads
before a decision exists, and no tag injection field was added.

---

## 5. Cookies

| Cookie | Attributes |
| --- | --- |
| `rb_admin_session` | HttpOnly, SameSite=Lax, Secure in production, path `/` |
| consent decision | HttpOnly where it is read on the server, SameSite=Lax, Secure in production |

`Secure` is conditional on production because a development server speaks HTTP; the preflight
refuses a production configuration that would send either cookie without it.

---

## 6. The boundaries reviewed

| Class | Position |
| --- | --- |
| SQL injection | every query is parameterised; no string-built SQL anywhere. Identifiers that must be interpolated (table names in the diagnostics) come from a fixed `as const` list, not from input. |
| XSS | React escapes by default. Exactly **two** `dangerouslySetInnerHTML` sites exist in the whole application: the consent boot script in `RootLayout` (nonced, with no interpolation of any input) and the structured-data block in `StructuredData` (escaped by `jsonLdScript`). The email HTML part is built by the template renderer, which escapes every substituted value and the template's own text, and is rendered as text in the admin preview. |
| CSRF | server actions carry Next's action id and are same-origin; `form-action 'self'` and SameSite=Lax cookies. No state-changing GET route exists. |
| IDOR | the attachment route was vulnerable and is fixed (§4 of the identity document). Lead, task and communication reads all go through the scope clause. |
| open redirect | not expressible — see `GP-07-REDIRECT-REGISTRY.md` §3. Notification links are constrained by CHECK to `^/admin(/...)?$`. |
| request size | the inquiry route refuses an oversized body by declared length and by streamed length. |
| file access | private R2 and local storage unchanged; delivery requires a permission and record-level reach. |
| public uploads | **remain disabled** (`PUBLIC_UPLOADS_ENABLED=false`). |
| credential exposure | no credential, host name or user name is printed by any diagnostics screen or any log line added in this batch. |

---

## 7. Production preflight

`scripts/cloud-preflight.mjs` gained a GP-07.5 section: cookie security, trusted ingress
(with the Hostinger note), `SITE_URL` consistency, SMTP configuration, marketing guards,
debug flags, and seed-admin removal.

It also carries a **standing release blocker**:

> Credentials that were exposed during development must be rotated and the rotation verified
> before this release goes to production.

The blocker is cleared only by `CREDENTIALS_ROTATED_VERIFIED=true`. **No credential was
rotated in this batch** — rotation is the owner's action on the owner's accounts, and doing it
from here would change production access without authorisation.

---

## 8. The security diagnostics screen

`/admin/security`, permission `security.view`, from `src/lib/security/diagnostics.ts`. Fourteen
checks in five states:

| State | Meaning |
| --- | --- |
| `verified` | checked here, in this environment, by this code |
| `configured` | a setting is present; its effect has not been tested from here |
| `missing` | not configured |
| `production` | only observable in a production build or deployment |
| `deferred` | not observable from this system at all |

**No production status is claimed as healthy.** Anything that can only be true on the server
is reported as `production`, not as a pass. No credential value appears.

---

## 9. Retention

See `GP-07-DATA-RETENTION-POLICY.md`.
