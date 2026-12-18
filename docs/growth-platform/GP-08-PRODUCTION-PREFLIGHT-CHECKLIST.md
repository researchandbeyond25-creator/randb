# GP-08.2 — Production Preflight Checklist (read-only)

**Stage gate:** GP-08.2. Authorized by this document? **No.** This is the plan for a stage that
needs its own explicit authorization. Nothing here was executed: no production service was
contacted while writing it, and every value below comes from this repository's own
configuration and documentation.

**Principle.** GP-08.2 is a *read-only* stage. It observes production, changes nothing, and
ends in a written answer to one question: is the frozen release candidate safe to migrate and
deploy? A check that cannot be made read-only belongs to a later stage.

The runnable part of this checklist already exists: `scripts/cloud-preflight.mjs`, run with the
production environment file and **never** with the local `.env`:

```
node --env-file=<production env file> scripts/cloud-preflight.mjs
```

It prints hosts, ports, bucket and user names and never a credential value. It fails loudly
rather than falling back: its whole reason for existing is that Next.js fills missing keys from
the local `.env`, which would point the application at localhost while appearing to run against
Aiven.

---

## 1. Deployment baseline (Hostinger)

| # | Check | How | Pass condition |
| --- | --- | --- | --- |
| 1.1 | What is deployed now | Hostinger panel / `git log` on the server, read-only | The running commit is identified and recorded, including whether it predates GP-04 |
| 1.2 | Node.js version | `node -v` on the host | Satisfies the engines field in `package.json`; the release candidate was built and verified on Node 22 |
| 1.3 | Build command | Hostinger's configured command | `npm run build` succeeds there; this project builds with **webpack** (`next build --webpack`), which is why `next.config.mjs` and the build script are part of the archive |
| 1.4 | Process manager and restart policy | Hostinger panel | A restart is possible and its effect on in-flight requests is understood |
| 1.5 | Disk space for `.next` and uploads | `df -h`, read-only | Enough for a full build plus the previous one |
| 1.6 | Current `SITE_URL` and domain mapping | Environment, read-only | Matches the public domain, https |

## 2. Database (Aiven PostgreSQL)

| # | Check | How | Pass condition |
| --- | --- | --- | --- |
| 2.1 | Host, port, database, user | `cloud-preflight.mjs` | Not loopback, not the local database; names recorded |
| 2.2 | TLS | `cloud-preflight.mjs` | Connection verifies the certificate chain **and** hostname; `DATABASE_SSL` is on and a CA is configured by `DATABASE_CA_CERT` or `DATABASE_CA_CERT_FILE` (escaped-newline certificates are supported) |
| 2.3 | Applied migration history | `SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version` — read-only | The **actual** list, whatever it is. Do not assume `0001`–`0007` are present (see GP-08-MIGRATION-AND-ROLLBACK-PLAN.md §1) |
| 2.4 | Checksum agreement | Compare each applied checksum against `db/migrations/*` in the frozen archive | Every applied migration matches byte for byte. A mismatch stops the release |
| 2.5 | Table, view and constraint counts | `information_schema`, read-only | Recorded as the pre-migration baseline |
| 2.6 | Owner identity | `SELECT count(*) FROM admin_roles WHERE is_owner` and the active owner count — read-only | Exactly one owner role; at least one active owner. If `0008` has not been applied these tables do not exist yet, which is itself the answer |
| 2.7 | Role privileges | `\dp`, read-only | The application role has exactly the privileges it already had. **GP-08 grants none** |
| 2.8 | Backup capability | Aiven console, read-only | A backup can be taken on demand and restored; retention window recorded |

## 3. Private storage (Cloudflare R2)

| # | Check | How | Pass condition |
| --- | --- | --- | --- |
| 3.1 | Provider selection | `STORAGE_PROVIDER=r2` | Not `local`: a local provider in production means uploads live on an ephemeral filesystem |
| 3.2 | Endpoint, bucket, region | `cloud-preflight.mjs` | Printed and recorded; no credential printed |
| 3.3 | Bucket is private | R2 console, read-only | No public bucket access; objects are served only through the application's own authorized route |
| 3.4 | Round trip | `npm run cloud:verify-r2` with the production env file — **writes a probe object** | Deferred to GP-08.3/8.6: it is not read-only, so it is not a GP-08.2 check |
| 3.5 | `PUBLIC_UPLOADS_ENABLED` | Environment | `false`. Public upload remains out of scope for this release |

## 4. Email (SMTP)

| # | Check | How | Pass condition |
| --- | --- | --- | --- |
| 4.1 | Host, port, secure flag, user | `cloud-preflight.mjs` | Printed and recorded |
| 4.2 | `MAIL_FROM` and `NOTIFY_EMAIL` | Environment | Set, and on a domain the business controls |
| 4.3 | Actual delivery | `npm run mail:verify` — **sends a message** | Deferred to GP-08.6, to one internal address, never a customer |
| 4.4 | `COMMS_LIVE_SEND` | Environment | **Unset or false** until GP-08.6 authorizes it. While unset, every administrator email uses the mock transport |

## 5. Ingress, cookies and headers

| # | Check | How | Pass condition |
| --- | --- | --- | --- |
| 5.1 | Trusted ingress | `TRUSTED_CLIENT_IP_HEADER`, `TRUSTED_PROXY_HOPS` | Set to the header Hostinger's proxy actually appends, with the real hop count. Unset means the application reads **no** forwarded header and every client resolves to `unknown` — safe, but it collapses rate-limit buckets together |
| 5.2 | What the proxy really sends | One read-only request to a diagnostic route, inspecting the header chain | The configured header and hop count match the observed chain. This is the one production fact GP-07 could not verify locally |
| 5.3 | `COOKIE_SECURE` | Environment | Not `false` in production, so session and consent cookies carry `Secure` |
| 5.4 | Response headers | `curl -I https://<domain>/` and `/admin`, read-only | CSP with a per-request nonce and no `unsafe-inline`/`unsafe-eval` in `script-src`; HSTS; `X-Frame-Options`; `nosniff`; `Referrer-Policy`; `Permissions-Policy`; COOP. `/admin` redirects to the login screen with `X-Robots-Tag: noindex, nofollow` |
| 5.5 | `style-src 'unsafe-inline'` | Same headers | Expected to be present. Documented limitation, not a regression (GP-07-SECURITY-HARDENING.md §4) |

## 6. Environment variables

Required in production, by name only — **no value is ever printed or recorded in this
repository**: `DATABASE_URL`, `DATABASE_SSL`, one of `DATABASE_CA_CERT` / `DATABASE_CA_CERT_FILE`,
`SESSION_SECRET`, `SITE_URL`, `STORAGE_PROVIDER`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`, `R2_REGION`, `SMTP_HOST`, `SMTP_PORT`,
`SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `NOTIFY_EMAIL`, `COOKIE_SECURE`,
`TRUSTED_CLIENT_IP_HEADER`, `TRUSTED_PROXY_HOPS`, `NODE_ENV=production`,
`PUBLIC_UPLOADS_ENABLED=false`.

**Must be absent in production:**

| Variable | Why |
| --- | --- |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Seed-admin variables. They exist for `scripts/create-admin.mjs` and for provisioning a disposable test namespace. An administrator password sitting in the production environment is a standing credential leak, and the owner account already exists |
| `LOCAL_DATABASE_URL`, `AIVEN_*`, `RB_TEST_DATABASE_URL`, `RB_DB_ISOLATED`, `E2E_*`, `RB_VERIFY_ADMIN_URL` | Migration-era and test-harness variables. None belongs in a running production environment |
| `COMMS_LIVE_SEND`, `MARKETING_LIVE_DELIVERY` | Activation guards — see §4.4 and §7 |
| `DEBUG` | Diagnostic output |

## 7. Activation guards

| Guard | Required state at GP-08.2 | Released by |
| --- | --- | --- |
| `COMMS_LIVE_SEND` | unset / false — every administrator email uses the mock transport | GP-08.6, after one internal test message |
| `MARKETING_LIVE_DELIVERY` | unset / false — advertising destinations stay in mock delivery | GP-08.8, separately authorized; live advertising activation is never implied by any earlier stage |
| `CREDENTIALS_ROTATED_VERIFIED` | unset — so the preflight **fails** with its release blocker | GP-08.3, by the owner, after rotating and verifying each credential. A scanner finding nothing does not clear it |

## 8. Backup and recovery

| # | Check | Pass condition |
| --- | --- | --- |
| 8.1 | An on-demand production backup can be taken | Confirmed in the Aiven console, read-only |
| 8.2 | A backup can be restored into an isolated environment | The rehearsal in GP-08.4 depends on it |
| 8.3 | `scripts/db-backup.mjs` and `scripts/db-verify-restore.mjs` are in the archive | They are: the restore verification is how "we have a backup" becomes "we have a backup that restores" |

---

## Exit criteria

GP-08.2 is complete when every read-only check above has a recorded answer, §2.3 and §2.4 have
produced the **actual** production migration baseline, and the three activation guards are
confirmed in their required state. Any mismatch in §2.4, or an unknown answer in §2.3, stops the
release until GP-08.4's rehearsal explains it.

GP-08.2 authorizes nothing further. GP-08.3 (credential and security remediation) is a separate
gate and needs the owner's explicit word.

---

## GP-08.2 execution record (added 2026-12-18, after the stage ran)

This checklist was written before GP-08.2 was authorized. The stage has now run, read-only.
Verified answers live in `GP-08.2-PRODUCTION-PREFLIGHT-REPORT.md`,
`GP-08.2-PRODUCTION-MIGRATION-BASELINE.md`, `GP-08.2-RELEASE-COMPATIBILITY-REPORT.md` and
`GP-08.2-PRODUCTION-BLOCKER-REGISTER.md`. The corrections below are the ones that change what
this checklist tells a later stage to do.

**1.3 Build command — corrected.** `npm ci --omit=dev` followed by `npm run build` **cannot
build this application**: `typescript` (for the `@/*` path alias) and `@tailwindcss/postcss`
(for the CSS pipeline) are devDependencies and are build-time requirements. Verified in a
disposable extraction of the frozen archive. The sequence is:

```
npm ci                 # full install — the build needs the dev dependencies
npm run build          # next build --webpack
npm prune --omit=dev   # optional, after a successful build
npm start              # next start
```

`GP-08-DEPLOYMENT-AND-LIVE-VERIFICATION-PLAN.md` step 6.4 still carries the old sequence and
needs the same correction (blocker BLK-03).

**Archive format — settled.** Hostinger's Web App archive deploy accepts `.tar.gz`/`.tgz`, so
the frozen archive needs no repackaging. Its single top folder
`research-and-beyond-campaign-ready-v1.0/` is handled by the **Root directory** build setting;
confirm it resolves there, and pin **Node 22.x** (the `engines` field only says `>=20.9.0`, so
the platform may otherwise pick Node 20).

**2.3 / 2.4 Production migration baseline — produced.** Production is the **GP-01 baseline**:
7 tables, 0 views, no `schema_migrations`, so all twelve migrations are **pending** and none may
be presumed applied. The migrations are additive and baseline-compatible. They cannot be run by
the application role — `rb_app` holds no `CREATE` on the schema or the database, by design — so
they must be applied with the privileged Aiven account. `scripts/sync-access.mjs` afterwards
needs DML only and runs as `rb_app`.

**Activation guards — confirmed.** `PUBLIC_UPLOADS_ENABLED` is not enabled in any profile
inspected, `MARKETING_LIVE_DELIVERY` is not `enabled`, and production has no `consent_records`
table yet, so no tracking or delivery path can fire. `CREDENTIALS_ROTATED_VERIFIED` remains
unset and was **not** set by GP-08.2.

**Still unverified after GP-08.2** (no access from this stage): the Hostinger panel's plan,
deployment identifier, Node version and process settings; the real production environment
variables; Aiven plan, backup retention and network restrictions; R2 bucket policy, public
development URL and CORS; SMTP configuration; and the trusted-ingress header chain, which is
verified after deployment by reading the "Request provenance" checks on `/admin/security`.
