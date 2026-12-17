# GP-07 — Final Acceptance Addendum

**Date:** 2026-12-17 · **HEAD:** `599027f` (unchanged) · **Working tree:** 164 GP-07 paths,
all unstaged and uncommitted · **Remote:** `origin/main` still `6cca45f`

This addendum closes the ten evidence items raised against the provisional GP-07 acceptance.
Nothing was reimplemented; completed audits were not repeated. Three real defects were found
while gathering the evidence and were corrected inside GP-07 scope, with the affected tests
rerun — they are listed in §10.

Persistent evidence lives outside the repository, in
`C:\Users\hi\AppData\Local\ResearchAndBeyond-v2\gp07-verification\`: `e2e-results.tsv` (one
row per verification group, keyed by a source fingerprint), `logs/` (per-group Playwright
output), `STATUS.md` (the running ledger), `evidence-final/` (32 responsive screenshots).

---

## 1. Full Playwright regression — actual counts

Ten groups, each recorded in `e2e-results.tsv` under the fingerprint of the source it ran
against, so an interrupted sweep resumes instead of restarting. Every group ran through
`npm run test:e2e:isolated`, which provisions a disposable `zz_e2e_*` namespace, starts the
application on port 3141 with SMTP/R2/mail/Aiven variables stripped, drops the namespace
afterwards and then **proves the owner's own schema is unchanged** by row counts and an FAQ
identity fingerprint. The only exception is group a10, noted below.

| Group | Specs | Passed | Failed | Flaky | Skipped |
| --- | --- | ---: | ---: | ---: | ---: |
| a1 authorization | `gp07-authorization` | **11** | 0 | 0 | 0 |
| a2 GP-07 surfaces | `gp07-admin-surfaces` | **5** | 0 | 0 | 0 |
| a3 consent gate | `gp06-consent-gate` | **8** | 0 | 0 | 0 |
| a4 tag runtime | `gp06-tag-runtime` | **6** | 0 | 0 | 0 |
| a5 consent a11y | `gp06-consent-a11y` | **6** | 0 | 0 | 0 |
| a6 admin behaviour | `gp03-admin-a11y`, `gp03-admin-crud`, `gp03-dev-containment` | **16** | 0 | 0 | 0 |
| a7 workflows | `gp05-crm-workflow`, `gp04-owner-workflow` | **13** | 0 | 0 | 0 |
| a8 public | ten GP-02/GP-04 public specs, **both** projects (desktop + mobile) | **75** | 0 | 0 | 0 |
| a9 admin evidence | `gp03-admin-evidence` | **10** | 0 | 0 | 0 |
| a10 responsive evidence | `gp02-evidence` | **17** | 0 | 0 | 0 |
| **Total** | | **167** | **0** | **0** | **0** |

Groups a2–a9 were recorded in one uninterrupted sweep (fingerprint `0629390…`, 2026-12-17
22:58–23:21). Group a1 was rerun afterwards, alone, under fingerprint `2471982…`: the only
source that changed between the two was `tests/e2e/gp07-authorization.spec.ts` itself — no
application source, no shared helper — and each group runs in its own process from its own
spec files, so the earlier rows remain valid rather than being reused for convenience.
Group a10 ran against the **production build** on `127.0.0.1:3200` with `GP02_OUT` pointed
outside the repository; it only reads public pages, so it needs no namespace.

**Structural skips, and why.** There are none left inside the groups above. Two structural
skips exist in the suite and both are deliberate:

* `gp07-authorization.spec.ts` skips its whole describe unless the connection string resolves
  to a `zz_e2e_*` namespace **and** `SESSION_SECRET` is set. It mints session cookies and
  writes synthetic administrators, so running it against the owner's database would be exactly
  the contamination the batch was told to prevent. Under the isolated runner it does not skip:
  all 11 tests ran.
* The unit suite's three database-backed files skip without `RB_TEST_DATABASE_URL`
  (`tests/integration/gp07-communication.test.ts`, `tests/integration/gp07-redirects.test.ts`,
  `tests/security/gp07-authorization.test.ts`). Measured both ways, same source:

| Command | Result |
| --- | --- |
| `npx vitest run` with `RB_TEST_DATABASE_URL` | 27 files, **385 passed, 0 failed, 0 skipped** |
| `npx vitest run` without it | **340 passed, 45 skipped** — the three files above, structurally |

`npx tsc -p tsconfig.json --noEmit`, `npx tsc -p tsconfig.test.json --noEmit` and
`npx eslint src scripts tests` are clean on the final source. `npm run build` (webpack) exits 0.

**One harness caveat, stated because it looks like a failure and is not:** vitest cannot be
run while `next dev` is running in this project — every test file then fails to collect with
`TypeError: Cannot read properties of undefined (reading 'config')`. The 385-test run above
was taken with the dev server stopped; it was reproduced in both directions (fails with dev
up, passes within seconds of stopping it). No test was counted as passed on the strength of
an interrupted run.

---

## 2. Authorization — permission matrix and record-level access

All of the following are **actual HTTP requests against the running application**, inside the
isolated namespace, with cookies minted the way the application mints them.

| Evidence | Result |
| --- | --- |
| Permission matrix: 20 GP-07 screens × 3 roles (content manager, CRM operator, analyst) | 60/60 verdicts matched `db/access-registry.json` — 200 where the preset grants the permission, redirect to `/admin/not-permitted` where it does not |
| Owner reaches every GP-07 screen | 8/8 → 200 |
| No session / forged signature | `/admin/security` anonymous → redirect to `/admin/login`; a cookie with a tampered signature → treated as no session, not as the account it names |
| Record-level lead access | CRM operator scoped `unassigned`: own lead 200, unassigned lead 200, another operator's lead refused; a second operator scoped `assigned` is refused the unassigned lead |
| Attachment access by id (IDOR) | `/api/admin/files/<own>` 200; `/api/admin/files/<other operator's>` refused; anonymous refused |
| Privilege escalation through a server action | Form loaded as owner, cookie swapped to a content manager, submitted: the action refused and `admin_roles` was byte-identical afterwards |
| Session revocation | A cookie that worked a moment earlier stops working once the account's session epoch is bumped |
| Disabled account | `is_active = false` ends the session on the next request |
| Cross-origin POST with a valid session | The record's `updated_at` is unchanged and the payload was never written |
| Cookie attributes, read off the server | `rb_admin_session`: httpOnly, SameSite=Lax, Path=/. `rb_consent`: SameSite=Lax, Path=/, **not** httpOnly by design (the banner must read its own decision; the cookie is signed, so editing it loses a permission rather than granting one) |
| Last-owner protection, attempted in SQL | Demoting or disabling the last active owner is refused by the `admins_last_owner_guard` trigger — not by the UI |

Supporting unit-level evidence on the same source: `tests/security/gp07-authorization.test.ts`
(19 tests, including two that run all seven report functions under a restricted scope and
compare scoped against unscoped totals) and `tests/security/gp07-permission-registry.test.ts`
(5 tests: no registry permission is left unenforced in `src`, every preset references an
existing key, publishing checks `content.publish`, revocation checks `sessions.revoke`).

A note on what the matrix cannot be fooled by: deleting a synthetic administrator is
impossible, because the audit table's foreign key would have to blank the actor and the
`admin_audit_no_update` trigger refuses every UPDATE. The spec therefore suffixes each
attempt's records instead of cleaning up — and the refusal is itself evidence that an actor
cannot be deleted out of the audit trail.

---

## 3. Rate limiting across processes, and header spoofing

Two `next start` processes against one disposable namespace, fourteen simultaneous POSTs to
`/api/inquiries` (limit: 5 per 10 minutes):

| Scenario | Accepted | 429 | Bucket rows | Inquiry rows |
| --- | ---: | ---: | ---: | ---: |
| Two processes, no forged headers (ports 3201/3202) | 5 | 9 (3 on one process, 6 on the other) | **1** (`scope=inquiry`, `count=14`) | 0 |
| Two processes, **a different forged `X-Forwarded-For` and `X-Real-IP` on every request**, no trusted ingress configured | 5 | 9 | **1** (`count=14`) | 0 |
| Two processes, `TRUSTED_CLIENT_IP_HEADER=x-forwarded-for`, `TRUSTED_PROXY_HOPS=1`, forged chain `203.0.113.x, 198.51.100.7` | 5 | 9 | **1** (`count=14`) | 0 |

One bucket and one count in every case: the limit belongs to the installation, not to a
process, and a forged forwarding header buys no fresh allowance. With no trusted ingress
configured the application reads no forwarded header at all; with one hop configured it counts
from the right, so the entry a real proxy appends decides and the attacker-controlled prefix
is ignored. Twelve unit tests in `tests/security/gp07-ingress.test.ts` cover the parsing rules
(hop counting, port/bracket/zone stripping, reading only the configured header, refusing a
nonsensical hop count). No IP address is stored: `bucket_key` is a truncated SHA-256 and
migration 0011's CHECK enforces that shape.

**Not verified:** behaviour behind Hostinger's real proxy. That is a production check.

---

## 4. Production-build CSP, headers, CSRF and GP-06 containment

Measured against the local production build (`npm run build` then `npm start` on
`127.0.0.1:3200`), not against the dev server:

* `Content-Security-Policy`: `default-src 'self'`; `script-src 'self' 'nonce-<per request>'
  'strict-dynamic'` with **no** `unsafe-inline` and **no** `unsafe-eval`; `object-src 'none'`;
  `frame-ancestors 'self'`; `form-action 'self'`; `base-uri 'self'`; `upgrade-insecure-requests`.
  **16 of 16 script tags carried that request's nonce, and the nonce differs per request.**
* `Strict-Transport-Security: max-age=63072000; includeSubDomains`,
  `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, a full `Permissions-Policy`,
  `Cross-Origin-Opener-Policy: same-origin`.
* `/admin` answers 307 to `/admin/login` with `X-Robots-Tag: noindex, nofollow`.
* `style-src` still allows `'unsafe-inline'`. That is a known, documented limitation of
  Tailwind's injected styles in this setup; it is recorded rather than described as solved.

**CSRF.** Two defences, separated deliberately in the evidence. A POST to a form route without
a `Next-Action` header is not a server-action invocation at all, so its status proves nothing —
what is asserted is that the record is untouched and the payload unwritten (§2). The defence
that stops a real cross-site submission is `SameSite=Lax` on the session cookie, read off the
server in the same group: a cross-site POST arrives with no session, so there is no identity
to abuse.

**GP-06 consent and network containment** regressed clean: groups a3 (8), a4 (6) and a5 (6).
No network request is made before permission exists; withdrawal purges the rows and the server
refuses subsequent collection; analytics and marketing default to denied.

---

## 5. Accessibility, responsive behaviour, local performance

| Check | Result |
| --- | --- |
| Contrast, 21 new GP-07 screens, light **and** dark | pass (group a2) |
| One `h1`, one `main`, non-empty `<title>` per new screen | pass (group a2) |
| No horizontal overflow at 390 px, new screens | pass (group a2) |
| Admin accessibility and keyboard behaviour | pass (groups a6, a9) |
| Consent banner and preferences accessibility | pass (group a5) |
| Public pages at 360 / 768 / 1280 / 1920 px, both languages, both themes, against the production build | **17 checks pass**, 32 screenshots in `gp07-verification/evidence-final/` (group a10); no unintended horizontal overflow, visible focus ring on the primary CTA |
| Production-build TTFB | `/en` 89–352 ms (156 KB), `/` 76–118 ms (178 KB) |
| Dev-server lab vitals (for contrast only) | LCP `/` 2064 ms, `/en` 2480 ms; TTFB 859–966 ms |

These are controlled local figures on one machine with a local database. They are not field
data and must not be quoted as such.

---

## 6. The GP-06 checkpoint, `599027f`

| Item | Evidence |
| --- | --- |
| Commit contents | **86 files changed, +11,915 / −88** |
| Secret scan of the commit | no credential match |
| Remote-tracking baseline | `origin/main` is still `6cca45f` — nothing was pushed |
| HEAD now | `599027f`, unchanged throughout the acceptance phase |
| Working tree | 164 GP-07 paths (114 modified, 50 untracked), all unstaged |

---

## 7. Final GP-07 changed-path secret scan

`gp07-verification/secret-scan.mjs`, run against the final change set:

* 195 files in the change set, 195 text files scanned.
* **32 credential-bearing environment values compared** against the file contents, never
  printed. Eight additional patterns (including bcrypt hashes) applied.
* **Result: no credential match.**
* Two non-credential matches, reported separately and by name rather than hidden:
  `NODE_ENV` = `production` in 43 files, and `AIVEN_TARGET_DB` = `research_and_beyond` in one
  documentation file. Neither carries authority.

The production secrets file the owner keeps outside the repository was never read, and no
environment value appears in any document, log or test fixture produced by this batch.

---

## 8. Synthetic consent-record cleanup, and owner data

* **Before deletion**, a dump was taken and retained:
  `research_and_beyond-2026-12-16T11-53-30-323Z.dump`. It contains exactly one
  `consent_records` row: `id 1`, receipt `ujghcP59pi3bGRofTJeC5A`, policy version
  `2026-12-15`, `necessary=t analytics=t marketing=f`, source `banner_save`, locale `en`,
  decided `2026-12-15 01:28+05`. That row was created by this project's own verification run,
  not by a visitor.
* **After deletion**, the live database holds 0 `consent_records`.
* **Owner data is intact and was compared row by row before and after:** inquiries 2,
  faqs 6, services 4, testimonials 4, process_steps 4, admins 1, inquiry_files 1 — identical
  on both sides.
* No other existing record was deleted. The FAQ deletion reported in an earlier batch is not
  repeated and remains recorded as having exceeded its authorization.

---

## 9. The five development dependency advisories

They are **closed, not suppressed**:

| Package | Advisories | Severity | Practical exposure here | Disposition |
| --- | --- | --- | --- | --- |
| `cross-spawn` (×3, via eslint) | GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f | critical, high, high | ReDoS on attacker-controlled command strings; eslint spawns only this repository's own tooling | `npm audit fix`, no major version change |
| `minimatch` (via eslint) | GHSA-3924-r96c-gp9w | low | ReDoS on attacker-controlled glob patterns; the globs are this repository's | `npm audit fix`, no major version change |
| `vitest`, `@vitest/mocker`, `@vitest/coverage-v8` | GHSA-5xrq-8626-4rwp, GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8 | critical, moderate, moderate | The critical one requires `vitest --ui`, which this project never runs; the mocker advisories require running untrusted test code or an attacker-supplied manual mock | exact pin moved **4.0.18 → 4.1.12**, a reviewed minor upgrade inside v4 — never `npm audit fix --force` |

None of these packages has ever shipped in the production bundle, which is why
`npm audit --omit=dev` read 0 throughout. **`npm audit` now reports 0 vulnerabilities with
development dependencies included.** The whole unit and integration suite was rerun on
vitest 4.1.12 (385 tests) because an unverified test-runner upgrade is itself a risk. The
earlier arborist crash (`Cannot read properties of null (reading 'edgesOut')`) was cleared by
removing the stale `node_modules/.package-lock.json` an interrupted `audit fix` had left, then
installing the two pins explicitly.

`zod` is on 4.6.7. One side effect of that upgrade was a real defect, found here — see §10.

---

## 10. Defects found during acceptance, and remaining gaps

### Product defects found and corrected inside GP-07 scope

1. **Every report screen returned 500 for every non-owner role.** `LEAD_SUMMARY_SQL` in
   `src/lib/bi/report.ts` read `FROM inquiries` with no alias, while the record-level scope
   fragment is written against `i`. For an owner the fragment is the constant `TRUE`, so the
   query was valid; for everybody else it was a syntax error. Every earlier probe had run as
   the owner, which is why it was invisible. Fixed by aliasing; covered by two new DB-backed
   tests that execute all seven report functions under a restricted scope.
2. **Turning any toggle off silently failed to save.** Under zod 4, a union containing
   `z.undefined()` no longer satisfies a *missing* object key, so an unchecked checkbox was
   rejected — hiding an FAQ, deactivating a service or unpublishing a testimonial redirected
   to `?error=` naming a field the owner never touched. A regression from the zod 3 → 4
   migration. Fixed with `.optional()` in `src/lib/validation.ts`; seven new unit tests pin the
   behaviour, and group a6 then passed 16/16.
3. **The footer "Cookie preferences" link did nothing before hydration.** The control is
   server-rendered but its listener is registered by the banner's effect. Fixed by disabling
   the control until the client is ready; group a3 then passed 8/8.
4. **Three permissions had no execution path.** `content.publish` and `sessions.revoke` were
   defined but their actions guarded on broader keys; `reports.export` described a feature that
   does not exist. The first two are now enforced at their actions, the third was removed:
   the registry became **36 permissions and 57 role grants** (was 37/58), and GP-08.1 then added
   `dashboard.company_metrics`, making it **37 and 57**. A new test prevents a
   permission from being defined and left unenforced.

Three further corrections were test defects, not product defects, and are recorded as such:
a vacuous last-owner assertion (the spec had made a synthetic account an owner, so demoting
one of two owners was legitimately allowed), a cross-origin probe that queried columns
`seo_defaults` does not have, and a cookie-attribute check that POSTed to `/admin/login` as if
it were a plain form instead of a server action.

### Unmet original GP-07 requirements

None outstanding. Every package in the batch is implemented and locally verified; the
production-dependent checks below were out of scope by instruction, not left undone.

### Remaining limitations, stated plainly

* ~~**Dashboard counters are company-wide.**~~ **Resolved in GP-08.1** under the owner's
  DECISION-02: company-wide figures are now the separate permission
  `dashboard.company_metrics`, and without it every counter, badge and follow-up count is
  taken inside the viewer's own record scope. See GP-08-RELEASE-CANDIDATE-MANIFEST.md.
* **Production is unverified**, by instruction: Hostinger's forwarded-header behaviour, real
  production response headers, SMTP delivery, rate limiting under real ingress, and every
  production migration.
* **`style-src 'unsafe-inline'`** remains in the CSP.
* **No scheduler exists.** `scripts/retention.mjs` is the only age-based deletion path and it
  must be invoked; the retention screen says so rather than implying automation.
* **Credential rotation is still an open release blocker**, untouched here by instruction.
* **A withdrawal that races an in-flight collection request** can briefly leave the two inert
  identity cookies in the browser. The database rows are purged and subsequent requests are
  refused; the cookies carry no authority once the server has withdrawn permission.
* **Administrator email is mock-verified only.** `COMMS_LIVE_SEND` was never set and no real
  customer message was sent.
* Vitest 4.1.12 prints a Vite `configLoader: 'native'` deprecation warning about
  `vitest.config.ts` being ESM loaded as CJS. Cosmetic; recorded so it is not mistaken for a
  failure.
* Vitest must not be run while `next dev` is running (§1).
* No legal-compliance claim is made anywhere in this batch: the consent work is described as
  what it does, not as GDPR, CCPA or universal compliance.

---

## 11. Recommended GP-08 release sequence

Nothing in GP-07 has been staged, committed, pushed or deployed, and GP-08 has not begun.
The order below is a recommendation for the owner's approval, not an action taken.

1. **Decide the dashboard-counter question** (§10). It is the one open product decision and it
   is cheaper to settle before the code is committed.
2. **Commit GP-07 as one checkpoint** on `main`, as GP-05 and GP-06 were — 164 paths, with the
   implementation report and this addendum included.
3. **Rotate credentials**, which is the standing release blocker. Nothing should reach
   production before this, and it needs the owner's own hands: no rotation was performed here.
4. **Run the production migration plan** for `0008`–`0012` against a restored copy of the
   production database first, then production, in the window the plan describes — with the
   verified backup taken immediately before.
5. **Configure trusted ingress for Hostinger** (`TRUSTED_CLIENT_IP_HEADER`,
   `TRUSTED_PROXY_HOPS`) and re-measure the rate limiter and client-address resolution behind
   the real proxy. Until that is measured, the limiter's identity in production is unproven.
6. **Verify production response headers and SMTP** from outside, then enable administrator
   email (`COMMS_LIVE_SEND`) on a single internal address before any customer receives a
   message.
7. **Schedule retention** by whatever mechanism the hosting offers, since the system
   deliberately ships none.
8. **Only then begin GP-08**, with the production-unverified items above as its first
   acceptance criteria rather than as assumptions.

---

**Standing constraints honoured throughout:** no production database or R2 contact, no
migration against production, no push, deployment, commit or staging, no live advertising
activation or real advertising-platform request, no real customer email, no credential
rotation, no unauthorized record deletion, no new privileges for the application role, no
GP-08 execution. Both preview servers are up: dev on `127.0.0.1:3000` and the production
build on `127.0.0.1:3200`. No test namespaces remain (`node scripts/test-db.mjs list`).
