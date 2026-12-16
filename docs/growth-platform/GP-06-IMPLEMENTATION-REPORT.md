# GP-06 — Marketing & Visitor Intelligence: implementation report

**Batch:** GP-06, Campaign Ready Release v1.0, Batch 6.
**Modules:** GP-11 (visitor intelligence), the session-level remainder of GP-12 (attribution),
the adapter layer of GP-13 (campaign and tracking integrations), and the GP-17 consent
capabilities those three depend on.
**Date:** 2026-12-15. **Local development only.** No production system of any kind was
contacted: no production database, no production storage, no deployment, no Git push, no
advertising account, and no real advertising-platform event.

---

## 1. What was delivered

| Work package | State |
| --- | --- |
| GP-05 local Git checkpoint | commit `84e01b6`, 64 files, not pushed |
| GP-05 §04.A qualification completeness | implemented, 42 unit tests |
| GP-05 §04.B automated test isolation | implemented and proved, including an interrupted run |
| Migrations 0005 / 0006 / 0007 | applied locally; 43 tables, 2 views |
| GP-06.1 consent and privacy foundation | implemented; eight-check gate passing |
| GP-06.2 first-party visitor intelligence | implemented |
| GP-06.3 advertising integration foundation | adapters implemented, **all disabled**, mock-verified only |
| GP-06.4 marketing intelligence dashboard | ten screens, all on real queries |

Supporting documents: `GP-06-CONSENT-AND-PRIVACY-SPEC.md`,
`GP-06-VISITOR-INTELLIGENCE-DATA-MODEL.md`, `GP-06-EVENT-REGISTRY-AND-ATTRIBUTION.md`,
`GP-06-ADVERTISING-INTEGRATION-SPEC.md`, `GP-06-MARKETING-ANALYTICS-METRIC-DICTIONARY.md`,
`GP-06-MARKETING-USER-GUIDE.md`, `GP-06-PRODUCTION-ACTIVATION-CHECKLIST.md`,
`GP-06-PRODUCTION-MIGRATION-PLAN.md`, `GP-06-TEST-ISOLATION-STRATEGY.md`.

---

## 2. Sequence A — the GP-05 checkpoint

One local commit, `84e01b6`, "feat(growth-platform): complete lead capture CRM and attribution
through GP-05": 64 files, 9,839 insertions, 1,304 deletions. `origin/main` remains `6cca45f`.
**Nothing was pushed.**

Secret scanning before the commit compared the staged diff against 41 known local environment
values **without printing any of them**. One match was found and classified: the plain database
name, which is not a secret. The pattern scan (keys, tokens, private-key headers, connection
strings) was clean. No file from an excluded category — environment files, credentials,
certificates, customer data, backups, local storage, build or test artefacts — was staged, and
no existing evidence was deleted in order to exclude it.

---

## 3. Sequence B — focused GP-05 hardening

### Qualification completeness

A separately calculated `Completeness` accompanies every score: criteria assessed out of seven,
weight assessed out of 100, a percentage, an assessment state, a one-line label, and a caution
when a score of 70 or more rests on 50% or less of the assessment. Derived on every read, never
stored.

It is **not** a confidence interval and **not** a validated probability, and it changes no
stage, priority or status. A manual override remains distinguishable from a calculated score and
**does not raise completeness** — overriding a number does not assess a criterion. Tests include
a lead with only one positively assessed criterion, the case that scores 100 from 20% of the
assessment.

### Test isolation

The underlying problem was that cleanup only ran when a test reached it; an interrupted GP-03
run left three inactive synthetic FAQ rows behind. The fix is a disposable namespace per run,
not better cleanup.

* `scripts/test-db.mjs` — creates `zz_e2e_<timestamp>_<hex>`, applies the baseline, migrations,
  seed and test administrator into it, and can list, drop and sweep. `assertLocalTarget()`
  allow-lists the loopback hosts and refuses `DATABASE_SSL=true`. `dropSchema()` refuses any
  schema not named `zz_e2e_*`.
* `scripts/e2e-isolated.mjs` — snapshots the owner's row counts and a FAQ identity fingerprint,
  creates the namespace, isolates uploads to a temporary directory, strips `SMTP_*`, `R2_*` and
  `MAIL_FROM` from the child environment, runs Playwright against its own server, then drops the
  namespace and re-compares.
* `tests/e2e/helpers/isolation.ts` — the per-spec guard. It does not trust `E2E_ISOLATED`: it
  issues `SHOW search_path` and accepts the run only when the session genuinely resolves to a
  `zz_e2e_` schema. Eight specs call it; a non-isolated run skips them with the reason and the
  command to use instead.

**Interruption proof.** The runner was killed mid-test (`taskkill /T /F`, nine processes). The
result: exactly one orphan namespace, port 3141 free, and the owner's schema untouched —
`faqs: 6` with the fingerprint `1:true,2:true,3:true,4:true,5:true,6:true`, `services: 4`,
`inquiries: 2`, and zero test rows. `npm run test:db -- sweep --minutes 0` then removed the
orphan.

**Nothing in this batch deletes an existing record.** The previously reported deletion of FAQ
ID 34 exceeded its authorization; that behaviour is not repeated, and the isolation document
records the point explicitly.

---

## 4. Sequence C — database

An earlier backup taken during the batch, `research_and_beyond-2026-12-14T20-10-43-588Z.dump`
(133.6 KiB), was verified against the then-current 32-table schema.

**The release backup is `research_and_beyond-2026-12-16T10-51-26-897Z.dump` (184.5 KiB)**, taken
from the final 43-table database after every test namespace had been dropped, stored outside the
repository, and verified by `npm run db:verify-restore` restoring it into a throwaway PostgreSQL
cluster created by `initdb` on a loopback-only port and destroyed afterwards. The source database
is never contacted by that script and no administrative credential is involved — the application
role has neither SUPERUSER nor CREATEDB, and was not granted either.

Result: **43 tables**; both views (`media_usage`, `published_media`) present and queryable; 43
primary keys, 60 foreign keys, 12 unique and 90 check constraints; 112 indexes; 29 sequences,
each at or past its table's maximum id; `media_assets.derivatives` jsonb with its array-only
constraint; 4 services, 4 published process steps, 4 of 4 active service snapshots readable, 6
FAQs, 4 testimonials, 2 inquiries; **migration history 0001–0007 with every checksum matching**
(`327b7d96dbe598b8`, `ca03f8fd310f688a`, `c757c181c736b000`, `6fb6eed436f06fe4`,
`5c0696d83790bbcc`, `b407a773b52a7408`, `245aa0b8111bddf4`); and a repeat migration run against
the restored copy reporting no pending work and no checksum drift. The throwaway cluster was
stopped and removed.

The three new migrations were applied **into a disposable namespace first**, inspected, and only
then applied to the owner's local database.

| Migration | Checksum | Adds |
| --- | --- | --- |
| `0005-consent-and-privacy` | `5c0696d83790bbcc` | `consent_policies`, `consent_records`, `consent_settings` |
| `0006-visitor-intelligence` | `b407a773b52a7408` | `analytics_event_types`, `visitors`, `visitor_sessions`, `analytics_events`, `lead_visitors`, additive `lead_attribution` columns |
| `0007-marketing-integrations` | `245aa0b8111bddf4` | `marketing_integrations`, `marketing_deliveries`, `campaign_links` |

Post-migration owner state: **43 tables, 2 views**, migration history 0001–0007; `faqs 6`,
`services 4`, `inquiries 2`, `activities 2`, `attribution 2`, `process_steps 4` — all unchanged.
A repeat `npm run db:migrate` reports "No pending migrations." `EXPECTED_TABLES` in
`scripts/db-verify-restore.mjs` was raised from 32 to 43. No additional privilege was granted to
the application role.

Two problems found and fixed while writing the migrations, both PostgreSQL constraints rather
than design changes: `COMMENT ON SCHEMA` does not accept bind parameters, and a `CHECK`
constraint cannot contain a subquery (the intended key-count bound on `props` became a
serialized-length bound, with a comment explaining why).

---

## 5. Sequence D and E — consent, and its gate

Described in full in `GP-06-CONSENT-AND-PRIVACY-SPEC.md`. In summary: three categories with the
optional two denied by default; a signed server-side cookie; enforcement on the server in every
collection and delivery path; a bilingual banner with three equally weighted controls and no
dismiss-without-answering; a focus-trapped preferences dialog; footer reopening and withdrawal;
versioned policies; bounded retention settings; and an administration screen that cannot switch
enforcement off, cannot pre-select a category, and accepts no markup.

**The gate found a real defect.** Check 5 failed on the first run: withdrawal purged the visitor
records from the database but left `rb_vid` and `rb_sid` in the browser, so the next request
still carried an analytics identifier. The database purge alone had passed every server-side
check. `POST /api/consent` now deletes both cookies on any outcome that denies analytics, and
all eight checks pass.

---

## 6. Sequence F and G — tracking and adapters

Described in `GP-06-VISITOR-INTELLIGENCE-DATA-MODEL.md`,
`GP-06-EVENT-REGISTRY-AND-ATTRIBUTION.md` and `GP-06-ADVERTISING-INTEGRATION-SPEC.md`.

The honest summary of GP-06.3, per destination:

| Destination | Implementation | Locally verified | Live |
| --- | --- | --- | --- |
| Meta Pixel | **functional** — loaded, initialised, events dispatched with a shared `eventID`, revoked on withdrawal | real browser, vendor host intercepted | no — no account, no id, disabled |
| Meta Conversions API | **functional** — real `fetch`, timeout, bounded retry, classification, dedup, withdrawal suppression | executed against a local HTTP server | no |
| GA4 | **functional** — `gtag/js` loaded, `send_page_view: false`, events dispatched | real browser, vendor host intercepted | no |
| Google Tag Manager | **partial** — container load and start event implemented and unit-tested; no container id exists, so no browser verification | unit tests only | no |
| Google Ads conversions | **functional (browser)**; server-side upload **deferred** | unit tests, shares the GA4 loader | no |
| Google Consent Mode | **functional** — default-denied before any library loads, update after, signals separate | real browser, ordering asserted | no |

No YouTube-specific adapter exists, deliberately: YouTube placements are attributed through
Google Ads and campaign parameters, and a separate YouTube pixel does not exist as a product.

Live delivery requires `NODE_ENV=production` **and** `MARKETING_LIVE_DELIVERY=enabled`, and the
resolved host must be in a one-entry allow-list. All three are enforced independently, and tests
assert each refusal. **No vendor host has ever been contacted by this installation:** the server
transport is exercised against a local HTTP server on 127.0.0.1, and every vendor request in the
browser spec is intercepted and answered by a local stub.

### 6.1 The gaps found after the first pass, and their resolution

Reading the final source rather than the documentation turned up two places where the batch
claimed more than it did. Both were corrected within GP-06 under the owner's authorization of
2026-12-16.

**GAP-06-01 — the server transport was never written.** `deliver()` ran every gate and then
returned `failed / not_configured`; there was no HTTP client anywhere in the marketing or
analytics code, and `deliver()` itself had no callers, so no authoritative lead fact could have
reached a destination even in principle. Resolved: endpoint resolution with a host allow-list, a
real `fetch` with an `AbortController` timeout, bounded retry with a retryable/terminal split,
response and exception classification that never echoes a vendor body or an error message,
deduplication against an already-accepted delivery, consent re-read between attempts, and an
injectable transport. Wired into the inquiry route (`lead_created`) and the CRM lifecycle
actions (`lead_qualified`, `lead_converted`). For an administrator's lifecycle decision the
permission consulted is **the visitor's stored receipt**, not the administrator's own cookie.
Verified by 23 tests in `tests/integration/gp06-delivery.test.ts` that drive the real transport
against a local HTTP server and assert on the bytes that arrived.

**GAP-06-02 — the browser runtime was not connected.** `tagSnippet()` and `publicConfig()`
existed, were unit-tested, and had no consumer; `RootLayout` injected only the theme boot
script, so no tag would have loaded even for a destination set live. Resolved: a new
`TagRuntime` client component mounted in both public layouts, asking a new server-authoritative
endpoint (`/api/marketing/tags`) that computes permission from the server's own signed cookie
and returns an empty list for an unresolved, stale or refused decision. It loads vendor
libraries as `<script src>` with literal hosts and calls vendor functions from module code — **no
string is evaluated and no inline script is injected**, so no `unsafe-inline` is needed. Verified
by `tests/unit/gp06-browser-runtime.test.ts` (17) and `tests/e2e/gp06-tag-runtime.spec.ts`
(six checks in a real browser with every vendor host intercepted, run on both the desktop and
the mobile project: **12 passed**).

**GAP-06-03 — no event was mapped anywhere.** Found while verifying GAP-06-02 in a browser: the
pixel loaded, `fbq('init')` ran, and no `PageView` ever arrived. Every
`marketing_integrations.event_map` in the database is `{}`, and `DEFAULT_EVENT_MAP` lived in code
with no reader. The consequence was total and silent: no browser event could dispatch, every
server delivery would have recorded "not mapped", and both admin screens would have listed no
mappings while this batch's documentation described them in detail. Resolved in
`registry.ts::toIntegration()`, which now falls back to the shipped default map when the stored
one is empty, so a destination works as documented out of the box and an administrator who edits
the map still overrides it. This was the most consequential defect of the batch: both of the
owner's named gaps would have been reported as resolved while the feature did nothing.

**A fourth, smaller gap found during the same pass.** `mode = 'test'` behaved identically to
`mode = 'disabled'`, while the admin panel displayed it as a distinct state — a status that
would have been believed. Test mode now runs every gate, builds the payload and records what it
*would* have sent, which is what makes it useful for confirming a mapping without activation.

**One consequence of GAP-06-02 worth stating.** Connecting the runtime required separating two
permissions in the tracker: a visitor who allows marketing but refuses analytics must have their
pixel work while nothing is written to this site's database. The detection now runs once and
feeds two sinks, each applying its own permission, rather than being duplicated inside the
advertising runtime where the two copies would have drifted.

---

## 7. Sequence H — the dashboard

Ten marketing screens, all reusing the GP-03 admin kit and the GP-05 metric helpers. No
competing dashboard architecture, no second design system, and no chart that is not reading real
data.

| Route | Screen |
| --- | --- |
| `/admin/marketing` | Marketing Overview |
| `/admin/marketing/acquisition` | Acquisition |
| `/admin/marketing/campaigns` | Campaign Performance (GP-05) |
| `/admin/marketing/landing-pages` | Landing Pages |
| `/admin/marketing/funnel` | Conversion Funnel |
| `/admin/marketing/attribution` | Lead Attribution (GP-05, copy updated) |
| `/admin/marketing/links` | Campaign Link Generator |
| `/admin/marketing/diagnostics` | Tracking Diagnostics |
| `/admin/marketing/integrations` | Tracking Integrations |
| `/admin/marketing/consent` | Consent & Privacy |

Only implemented destinations are activated in `src/components/admin/nav.ts`.

Honesty properties, in one list: "tracked" is labelled everywhere it appears and is never
presented as all visitors; leads come from the CRM so they include visitors who refused; the
funnel names each stage's reporting unit and says that the stages are independent totals;
impressions, clicks, spend, cost per lead, cost per acquisition, ROAS and revenue are rendered
as unavailable with their reason; and no consent acceptance rate is reported, because computing
one would require counting the visitors who refused.

---

## 8. Verification

| Gate | Result |
| --- | --- |
| `npm run typecheck` | clean |
| `npm run typecheck:test` | clean |
| `npm run lint` | clean |
| `npx vitest run` | **278 passed**, 19 files, 0 failed, 0 skipped (190 at the GP-05 baseline, 238 before the gap corrections) |
| `tests/unit/gp06-consent.test.ts` | 20 passed |
| `tests/unit/gp06-analytics.test.ts` | 19 passed |
| `tests/unit/gp06-browser-runtime.test.ts` | 17 passed (GAP-06-02) |
| `tests/e2e/gp06-tag-runtime.spec.ts` (isolated) | **12 passed** — six checks on each of the desktop and mobile projects, every vendor host intercepted |
| `tests/integration/gp06-delivery.test.ts` | 23 passed, driving the real transport against a local HTTP server (GAP-06-01) |
| `tests/unit/gp05-crm-core.test.ts` | 42 passed |
| Consent acceptance gate (isolated) | **8 passed** |
| `npm run build` (Webpack, Hostinger-compatible) | succeeded |
| Full Playwright suite (isolated) | see §8.1 |
| Admin route smoke test | all 11 marketing and CRM routes returned 200 with their expected heading |

Two GP-05 unit assertions were updated rather than the code: they asserted the old privacy
wording ("no analytics, advertising or third-party tracking scripts"), which GP-06 correctly
replaced with "nothing beyond the strictly necessary runs without your permission" and "no
advertising platform connection is switched on at present". The new assertions check the
replacement wording in both languages.

### 8.1 Playwright

Run with `npm run test:e2e:isolated`, inside a disposable namespace, with the owner's schema
compared before and after.

The suite was run in resumable groups, each recorded in a verification directory kept outside
the repository (`%LOCALAPPDATA%\ResearchAndBeyond-v2\gp06-verification`) with the source
fingerprint it was run against, its exit status, its log and its tally. Every figure below is a
completed run: an interrupted, skipped or unverified test is not counted as passed.

| Group | Specs | Result |
| --- | --- | --- |
| g1 tag-runtime | `gp06-tag-runtime` | **12 passed**, 0 failed, 0 flaky (both projects, 1.5 m) |
| g2 consent gate | `gp06-consent-gate` | **8 passed** (44.3 s) |
| g3 consent accessibility | `gp06-consent-a11y` | **6 passed** (21.9 s) |
| g4 workflows | `gp05-crm-workflow`, `gp04-owner-workflow` | **13 passed** (1.9 m) |
| g5 admin evidence | `gp03-admin-evidence` | **10 passed** (2.6 m) |
| g6 admin behaviour | `gp03-admin-a11y`, `gp03-admin-crud`, `gp03-dev-containment` | **16 passed** (1.7 m) |
| g7 public | ten public specs | **75 passed**, 59 skipped (both projects, 8.3 m) |
| g8 evidence shots | `gp02-evidence` | **17 passed** (2.6 m) |

Totals: **157 passed, 0 failed, 59 skipped**, across eight groups. Every run provisioned its own
`zz_e2e_*` namespace, dropped it at the end, and compared the owner's schema before and after;
each printed *"the owner's own schema is byte-for-byte unchanged"*. No namespace remains.

Three failures were investigated during these runs and none of them was a defect in shipped
behaviour. They are recorded here because a report that lists only the final green run is not a
verification record.

1. **`gp03-admin-evidence` appeared to hang for 178 s.** Extracting the Playwright trace showed
   `Frame.getAttribute` unfinished on a lead link: `getAttribute` auto-waits, and a disposable
   namespace has no leads, so the locator matched nothing until the test timed out. Fixed by
   bounding that one wait to 5 s — a wait that should always have been bounded, not a raised
   timeout. A warm-up hook added while the cold-compilation theory was still open was reverted
   once direct measurement disproved it: all eleven admin screens answer in under a second.
2. **`gp03-admin-crud` testimonial rating failed once** (`#rating` read 4 after being saved as 5).
   It did not reproduce: the single test passes in 14.0 s and the whole group 16/16 on an idle
   machine. The one failure occurred while the unit suite was running concurrently with
   Playwright. Recorded as contention, not as a defect, and the code path was read end to end
   (hidden `id` field, `saveTestimonial` UPDATE, schema coercion) without finding a fault.
3. **`gp06-tag-runtime` checks 1 and 5 failed on fixed waits of my own making.** The spec slept
   for a guessed duration and then asserted; a first-request route compilation is slower than
   that. Both now wait on the fact itself (`expect.poll` on the recorded vendor call), and the
   routes the spec visits are compiled in `beforeAll`. The product behaviour was never in
   question — check 5 passed alone, with `["consent","revoke"]` recorded, before the change.

One unit test was corrected rather than the code, and the correction is worth naming: it asserted
that an empty `event_map` means "unmapped", which stopped being true when the registry began
falling back to the shipped default map. It now pins both facts separately — an event genuinely
outside the map is refused, and an empty stored map uses the defaults.

### 8.2 Skipped categories

The structural skips are unchanged from GP-05 in kind: specs that require published owner
content which does not exist on a seeded database, and the mobile project's re-measurement of
layout checks that are already pinned to explicit viewport widths. The GP-06 consent gate adds
no skips of its own when run isolated; outside a disposable namespace it skips deliberately,
which is the guard working.

---

## 9. Security and privacy verification

| Check | Result |
| --- | --- |
| Admin authentication required before any analytics read | yes — `requireAdmin()` on every marketing page |
| Authorization before any configuration mutation | yes — `requireAdmin()` in every server action |
| Consent enforced in the browser **and** on the server | yes — the server reads its own signed cookie |
| Strict event validation | registry names only, allowlisted properties, closed vocabularies |
| SQL parameterisation | yes; the only interpolations are integer literals from `Number(limit)` |
| Stored-XSS prevention | no admin field is rendered as markup; snippets escape their identifier |
| Request and payload limits | 16 KiB body, 20-event batch, 120/10min on analytics; 2 KiB and 20/10min on consent |
| Deduplication | `event_id` UNIQUE; delivery unique on `(logical_event_id, destination)` |
| Credential handling | environment-variable names only; masked presence indicators; no token field anywhere |
| Customer data in public caches | none; both API routes are `no-store` |
| Sensitive data in logs or screenshots | none; the diagnostics screen shows no identifier |
| Optional tracking before consent | none — proved by gate checks 1 and 2 |
| Unauthorized third-party requests | none — proved by gate check 8 |
| CSP implications | reviewed and documented; **no CSP change made**, because no tag is enabled |

No protection was weakened for an adapter's benefit. Tracking code is conditionally loaded and
does not block initial rendering.

**Not resolved by this batch, and not claimed to be:** the pre-existing Zod advisory, credential
rotation, trusted ingress configuration, shared rate limiting across instances, and production
SMTP.

---

## 10. Known limitations

1. **No vendor has ever answered a request from this installation.** The transport and the
   browser runtime are functional and locally verified, but the pinned Graph API version, the
   request shape and the error vocabulary were written from published documentation and have
   never been confirmed by Meta or Google. That confirmation is a live-activation step.
2. **Google Tag Manager is partial.** The container load is implemented and unit-tested, but
   with no container id there is nothing to load, so there is no browser verification of it —
   and what a container does once loaded cannot be policed from the page. Every tag inside a
   container must be reviewed before it is switched on.
3. **Google Ads server-side conversion upload is deferred.** It needs an OAuth service account
   and a developer token; `resolveEndpoint` has no endpoint for it and says so rather than
   pretending otherwise. Browser-side conversions are functional.
4. **There is no background worker.** Retention cleanup and any future retry are scripts, not
   scheduled jobs. No claim is made that automatic delivery or retry is operational.
5. **Meta deduplication is unverified.** It cannot be verified without an authorized live test.
6. **Analytics figures cover only consented visitors.** This is by design and is labelled, but
   it means the dashboard is not a traffic report.
7. **One consent record exists in the owner's development database** — see §11.
8. **No legal review.** The disclosures describe the software; whether they are sufficient is a
   question for a lawyer in the operating jurisdiction.

---

## 11. Disclosure: one row written by my own smoke test

While verifying `/api/consent` against the local development server, a single `POST` was made
with `{"analytics":true,"marketing":false}`. It wrote **one row** into `consent_records`
(`id 1`, source `banner_save`, locale `en`), in a table that was empty at migration time. No
other GP-06 table was written: `visitors`, `visitor_sessions`, `analytics_events`,
`lead_visitors`, `marketing_deliveries` and `campaign_links` are all still empty, and no owner
record was touched (`inquiries 2`, `faqs 6`, `services 4` — unchanged).

The row has been **left in place** rather than deleted. Deleting it without asking would repeat
the pattern that was criticised over FAQ ID 34, and it is harmless where it is. It can be
removed on request; all subsequent runtime verification was done inside a disposable namespace
instead.

---

## 12. Local preview, verified

Both servers run on loopback only and were checked with real HTTP requests, not by assuming a
"ready" line means a working page. Anonymous and authenticated requests were made to every admin
route, so the result shows the guard working rather than only the page rendering.

| Server | Command | Address |
| --- | --- | --- |
| Development | `npm run dev -- --hostname 127.0.0.1 --port 3000` | `http://127.0.0.1:3000` |
| Production preview | `npm start -- --hostname 127.0.0.1 --port 3200` | `http://127.0.0.1:3200` |

Public, 200 on both, correct heading in the correct language: `/` (Bangla home), `/en` (English
home), `/privacy`, `/en/privacy`, `/cookies`, `/en/cookies`, `/terms`, `/en/terms`,
`/sitemap.xml`, `/robots.txt`, `/api/consent?lang=en`, `/api/marketing/tags`. The consent
preference dialog has no URL of its own by design: it is reached from the footer control on
every page, which is what the accessibility spec drives.

Admin, **307 without a session and 200 with one** on both servers: `/admin`, `/admin/leads`,
`/admin/leads/qualification`, and all ten marketing routes — `/admin/marketing`,
`/admin/marketing/acquisition`, `/admin/marketing/attribution`, `/admin/marketing/campaigns`,
`/admin/marketing/consent`, `/admin/marketing/diagnostics`, `/admin/marketing/funnel`,
`/admin/marketing/integrations`, `/admin/marketing/landing-pages`, `/admin/marketing/links`.
Every one returned its expected heading. The production preview answered each in 7–44 ms.

## 13. Final state of the owner's database

Checked after the last test run: **43 tables, 2 views**; `consent_policies 1`,
`consent_records 1` (§11), `consent_settings 1`; `visitors`, `visitor_sessions`,
`analytics_events`, `lead_visitors`, `marketing_deliveries`, `campaign_links` all **0**;
`marketing_integrations 6`, every one `mode = disabled` with an empty `public_id`, so nothing can
load and nothing can be sent; `inquiries 2`, `faqs 6`, `services 4`, `testimonials 4`,
`process_steps 4`, `admins 1` — unchanged. **No `zz_e2e_*` namespace exists.**

A secret scan over all 86 changed and untracked paths compared them against 42 known local
environment values **without printing any of them**. Two matched and both were classified as not
secret: the value of `NODE_ENV` (an environment name) and `AIVEN_TARGET_DB` (a plain database
name) — the same classification as the GP-05 checkpoint. The pattern scan (private-key headers,
connection strings with passwords, live API keys, Meta and Google token shapes, GitHub and AWS
key shapes) found nothing. No environment file, credential, certificate, backup or customer
record is in the change set.
