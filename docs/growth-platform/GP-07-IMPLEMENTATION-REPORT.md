# GP-07 — Implementation report

**Batch:** GP-07 — Business Intelligence, SEO, Communication & Security Hardening.
Campaign Ready Release v1.0, Batch 7. **Modules:** GP-14, GP-15, GP-16 and the remaining
GP-17 capabilities. **Date:** 2026-12-17.

**Local development only.** No production database, no production R2 bucket, no advertising
platform, no mail server and no customer was contacted during this batch. Nothing was pushed
and nothing was deployed. All GP-07 changes are left unstaged and uncommitted on `HEAD`
`599027f`.

---

## 1. What was built

| Package | Delivered | Screens | Migration |
| --- | --- | --- | --- |
| 07.1 Business intelligence | five date-ranged reports over the existing analytics and CRM layers | 5 | none |
| 07.2 SEO and structured data | central SEO workspace, one metadata resolver, typed structured data, redirect registry, diagnostics | 6 | `0010` |
| 07.3 Communication | communication centre, bilingual templates with revisions, per-lead compose/preview/send, delivery diagnostics, notification centre | 5, plus a panel on the lead page | `0009`, `0012` |
| 07.4 Identity and authorization | 37-permission registry, six roles, record-level lead scope, session revocation, append-only audit trail | 6 | `0008` |
| 07.5 Security hardening | zod upgrade, trusted ingress, PostgreSQL rate limiter, nonce CSP, preflight extensions, retention review, diagnostics | 2 | `0011` |
| 07.6 Integration and verification | navigation, implementation-to-requirements check, six new test files, backup and verified restore | — | — |

**24 new admin screens** — three of them parameterised editors (a role, an SEO route, a
template) — all reachable from the existing navigation, all permission-aware, all built from the GP-03 component kit. **No new design
system.**

---

## 2. Database

Five additive migrations, `0008` through `0012`, each applied after a fresh backup and a
verified restore, each re-run to prove the no-op path. **43 tables → 58 tables.** No column,
table, constraint or row was dropped or rewritten; no privilege was granted to the application
role. The per-migration detail is in `GP-04-DATABASE-MIGRATION-REGISTER.md`.

One record was deleted in this batch, under DECISION-02: the single verified synthetic
`consent_records` row, id 1, inside a transaction that affected exactly one row, after its
attributes and dependencies were checked and a private backup was taken. **No other record was
deleted.**

---

## 3. Verification, as actually run

| Check | Result |
| --- | --- |
| `npx tsc -p tsconfig.json --noEmit` | clean |
| `npx tsc -p tsconfig.test.json --noEmit` | clean |
| `npx eslint src scripts tests` | clean |
| `npx vitest run` with `RB_TEST_DATABASE_URL` | 27 files, **385 passed, 0 failed, 0 skipped** (final acceptance run, vitest 4.1.12) |
| `npx vitest run` without it | 327 passed, **43 skipped** — the three database-backed files skip structurally, by design |
| `npm run build` (webpack) | exit 0 |
| `npm run db:migrate` | `0012` applied, then "Database is up to date" |
| `npm run db:backup` + `node scripts/db-verify-restore.mjs` | **restore verified** against the final source state |
| `node scripts/test-db.mjs list` | no test namespaces |
| Route probe, warmed dev server | every GP-07 URL anon **307**, authenticated **200**, with its expected title |

The six new test files: `tests/unit/gp07-reporting-and-seo.test.ts` (22),
`tests/unit/comms-template.test.ts` (14), `tests/integration/gp07-redirects.test.ts` (11),
`tests/integration/gp07-communication.test.ts` (15),
`tests/security/gp07-authorization.test.ts` (17), `tests/security/gp07-ingress.test.ts` (10).
Database-backed tests run inside a disposable `zz_e2e_*` schema and drop it afterwards; the
owner's database is never mutated by a test.

**The restore verification checked**, in a throwaway loopback-only cluster that was removed
afterwards: 58 tables, 2 views both queryable, 58 primary key / 82 foreign key / 15 unique /
137 check constraints, 148 indexes, 36 sequences all at or past their table's maximum id,
migrations `0001`–`0012` with their checksums, a repeat migration run as a no-op, exactly one
owner role with one active owner, 37 permissions and 57 role grants (the 37th, `dashboard.company_metrics`, was added in GP-08.1 and is granted to no preset), all four authorization
guard triggers present by name, the audit table still refusing an UPDATE, and a representative
report query answerable.

---

## 4. What is true, and in what sense

**Functional and locally verified** — reports, SEO workspace, structured data, sitemap
behaviour, redirect registry and its execution path, template management and validation,
notification centre, roles and permissions, record-level lead scope, session revocation, audit
trail, rate limiter, trusted ingress, CSP and response headers, preflight, retention dry run,
diagnostics.

**Mock-verified** — administrator-initiated email. Every send in this batch used the mock
transport. `COMMS_LIVE_SEND` was never set. **No real customer communication was sent.**

**Resolved during acceptance** — the five development-only npm advisories
(`@vitest/mocker`, `cross-spawn` ×3, `minimatch`) are closed, not suppressed: `npm audit fix`
upgraded `cross-spawn` and `minimatch`, and `vitest` / `@vitest/coverage-v8` were pinned
4.0.18 → 4.1.12, which replaced the affected `@vitest/mocker`. `npm audit` now reports
**0 vulnerabilities** with development dependencies included, and `npm audit --omit=dev`
reports 0. `zod` is on **4.6.7**. See GP-07-ACCEPTANCE-ADDENDUM.md §9 for each advisory's
severity and practical exposure.

**Production-unverified** — the Hostinger proxy's actual forwarded-header behaviour, real
production response headers, SMTP delivery, rate limiting under real ingress, and every
production migration. None of these can be verified without contacting production, which this
batch was not authorized to do.

**Deferred, by instruction** — GP-18 blog, landing-page builder, bulk marketing email,
scheduled follow-up sequences, WhatsApp or SMS dispatch, a general automation engine, AI
profiling, advertising budget management, and anything financial.

---

## 5. What this batch does not claim

* No page is reported as indexed. No ranking, no rich result, no Core Web Vitals field data.
  Nothing crawls an external site.
* No message is reported as delivered. `sent` means the mail server accepted it; there is no
  `delivered` state in the schema, and a clicked WhatsApp link is logged as an opened link,
  never as a message.
* No scheduled cleanup is running. Nothing in this system runs on a timer:
  `npm run retention:review` is a dry run, and every retention policy is disabled.
* No credential was rotated. Previously exposed credentials are recorded in
  `scripts/cloud-preflight.mjs` as a **mandatory production release blocker**.
* No production status is reported as healthy. The diagnostics workspace distinguishes
  verified-locally, configured-but-unverified, missing, production-only and deferred, and
  shows no credential value.
* No revenue, spend, ROAS, CAC, lifetime value or payment figure exists anywhere. The system
  records no financial data.
* No statutory compliance is claimed, on any page or in any document.

---

## 6. Defects found and fixed inside this batch

The implementation-to-requirements check found and corrected, in GP-07's own work: a
`/sitemap.xml` regression where the `seo_pages` rewrite dropped the rule that an empty
collection is not listed; Service JSON-LD emitting the Bangla path on English pages and a
breadcrumb that published `/en/` as a second homepage address; an attachment IDOR reachable
before the record-scope rules were applied inside the query; three disconnected exports left
with no execution path, removed rather than kept as dead code; a stale GP-05 comment claiming
per-record access was GP-17's work; and two stale screens claiming behaviour the system does
not have. A stale restore-verification constant (43 tables) and two unscoped schema queries in
the same script were also corrected.

---

## 7. Where to read the detail

`GP-07-BUSINESS-INTELLIGENCE-SPEC.md`, `GP-07-SEO-AND-STRUCTURED-DATA-SPEC.md`,
`GP-07-REDIRECT-REGISTRY.md`, `GP-07-COMMUNICATION-AND-TEMPLATES-SPEC.md`,
`GP-07-IDENTITY-ROLES-AND-PERMISSIONS.md`, `GP-07-SECURITY-HARDENING.md`,
`GP-07-DATA-RETENTION-POLICY.md`, `GP-07-PRODUCTION-MIGRATION-PLAN.md`,
`GP-07-ADMIN-USER-GUIDE.md`, and this report. Registers updated:
`GP-MASTER-MODULE-REGISTER.md`, `GP-RELEASE-ROADMAP.md`,
`GP-04-DATABASE-MIGRATION-REGISTER.md`, `GP-06-MARKETING-ANALYTICS-METRIC-DICTIONARY.md`,
`GP-ADMIN-COMPONENT-INVENTORY.md`, `GP-05-CRM-USER-GUIDE.md`, `GP-06-MARKETING-USER-GUIDE.md`,
`GP-06-PRODUCTION-ACTIVATION-CHECKLIST.md`.

Verification evidence is persisted outside the repository at
`C:\Users\hi\AppData\Local\ResearchAndBeyond-v2\gp07-verification\results.tsv`.
