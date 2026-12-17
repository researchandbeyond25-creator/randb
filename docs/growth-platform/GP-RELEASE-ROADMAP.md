# GP Release Roadmap — Campaign Ready Release v1.0

**Baseline:** `6cca45f` · **Updated:** 2026-12-14 · **Status:** Batches 1–5 complete
(GP-01, GP-02, GP-02A, GP-02B, GP-03, GP-04 — which delivered GP-05's remainder, GP-06,
GP-07 and GP-08 — and GP-05, which delivered GP-09, GP-10 and the lead-level half of
GP-12), awaiting owner approval of GP-04 and GP-05

> **Approved business architecture (2026-12-11).** The public site expands from a research
> consultancy landing page into a research, intelligence and technology business website on
> three pillars: Research (Knowledge & Discovery), Intelligence (Data & AI), Technology
> (Software & Innovation). Batch 2 therefore ran in three parts — GP-02, GP-02A, GP-02B —
> and Batch 4 grows to cover the new content entities.

> The **Research & Beyond Business OS** roadmap is **SUSPENDED, NOT CANCELLED.** Its
> documents are preserved intact at `RB_REQUIREMENTS_BASELINE/` and
> `RB_DEVELOPMENT_BASELINE/`. It resumes when the owner lifts the suspension; the Growth
> Platform release takes precedence until then. `06_ENGINEERING_GOVERNANCE.md` remains
> binding throughout.

---

## Minimum campaign-ready release vs advanced enhancements

The release separates into two tiers. **The minimum tier is what makes a paid campaign
measurable.** Everything else improves the platform but does not gate campaign launch.

### Minimum campaign-ready (Batches 1–5)

| Module | Why it is minimum |
|---|---|
| GP-01 Production recovery | Site must be reliably live — **done, bar owner blockers** |
| GP-02 Public UI/UX (+02A, +02B) | Paid traffic lands here; conversion rate is decided here — **done, awaiting approval** |
| GP-03 Admin design system | 15 later modules render through it; building it late means rework |
| GP-04 Website CMS | Campaign copy must change without a deploy |
| GP-08 Media library | Products and case studies cannot ship without it |
| GP-09 Lead capture | Already strong; needs attribution fields |
| GP-10 Lead CRM | A lead with no owner and no next action is a lost lead |
| **GP-12 Marketing attribution** | **Without it, no campaign can be evaluated at all** |
| GP-17 S1–S3 security | Must close before public announcement |

### Advanced enhancements (Batches 6–8)

GP-06 products, GP-07 portfolio, GP-11 visitor intelligence, GP-13 tracking integrations,
GP-14 analytics, GP-15 SEO depth, GP-16 communication sequences, GP-18 blog, and the
remaining GP-17 hardening (S4–S7).

**Note on GP-06 and GP-07.** GP-02B built the product and project *presentation* layer and
its typed contracts. What remains for those modules is persistence and admin management,
which now sits with GP-04 in Batch 4 — so GP-06 and GP-07 shrink to their collection and
detail routes.

**Requires external account approval — start these applications early, they are not
engineering-bound:** Meta Business / Conversions API, Google Ads conversion tracking,
YouTube conversion tracking, and an SMTP or transactional mail provider credential.

---

## Pre-campaign release gate (GP-02 correction)

Every item below must close **before paid traffic is bought**, regardless of which batch
the work sits in. These are not hardening nice-to-haves; under paid traffic each one
either wastes spend or breaks the funnel.

| Gate | Why it blocks a campaign | Source |
|---|---|---|
| `TRUSTED_CLIENT_IP_HEADER` confirmed set in production | Unset, every visitor shares the bucket `inquiry:unknown`, so one bad actor locks out all real leads for 10 minutes. **GP-07.5 implemented explicit trusted-ingress configuration and the preflight checks it; the Hostinger proxy's actual header behaviour is still unverified, so this gate stays open** | GP-01 S5 |
| Inquiry rate limiting verified effective under real ingress | Per-process in-memory limits are not a control once traffic or instances scale. **GP-07.5 replaced the per-process limiter with a PostgreSQL-backed one, verified across two independent clients locally; behaviour under real production ingress is still unverified** | GP-01 S6 |
| SMTP notification verified end to end | Paying for leads nobody is notified about is not an acceptable operating state, even though inquiries are stored safely | GP-01 S8 |
| ~~Zod advisory resolved~~ | **Closed in GP-07.5** by upgrading to a patched version and re-running the affected validation tests; `npm audit --omit=dev` reports 0. Five development-only advisories remain **unresolved** and are listed in `GP-07-SECURITY-HARDENING.md` | GP-01 S4 |
| Previously exposed credentials rotated and verified | Recorded by GP-07.5 as a **mandatory release blocker**, enforced in `scripts/cloud-preflight.mjs`. No credential was rotated in GP-07 | GP-01 S3 |
| `COMMS_LIVE_SEND` decision made deliberately | Administrator-initiated email is inert until it is set to `true` alongside working SMTP. It was never set in GP-07, and no real customer message was sent | GP-07.3 |
| S1 default admin confirmed absent (read-only) | Previously resolved per FINAL-03; needs reconfirmation only | GP-01 S1 |
| S2 seed `ADMIN_*` cleared, S3 rotation confirmed | Owner-side credential hygiene | GP-01 S2, S3 |
| Consent infrastructure live **before** any tracking tag | GP-13 cannot begin until GP-17 consent exists | GP-02 §8 |
| `SITE_URL` confirmed set in production | Without it the sitemap returns empty and canonical and hreflang links are omitted, so paid traffic lands on pages search engines cannot attribute | GP-04 |
| `STORAGE_PROVIDER=r2` confirmed set in production | Left on the local-disk default, uploaded media is written to the application's own filesystem and does not survive a redeploy — every image on the site would disappear mid-campaign | GP-04 |
| Verified backup **restore** proved against production | The procedure now exists and is proved against the fully-migrated development database: `npm run db:verify-restore` creates its own throwaway cluster, so no privileged role is needed. What remains is running it on a **production** dump. An unverified backup is not a rollback plan for a database that now holds the website's content | GP-04, GP-04A |
| `sharp` confirmed installed and loading on the production host | Image uploads fail without it, by design — they do not fall back to storing the original, because the original carries EXIF and GPS data. Verified by dependency resolution only, not on the host | GP-04A |
| Migration `0004-lead-management` applied to production and verified | Until it is, the production panel has no CRM: no stage, no owner, no follow-up, and **no attribution row**, so campaign traffic arrives unmeasured. The verification queries are in `GP-05-PRODUCTION-MIGRATION-PLAN.md` §4 | GP-05 |
| `EXPECTED_TABLES = 58` reconciled against the production schema | The constant has since moved 32 → 43 → 58 as GP-05, GP-06 and GP-07 added tables. Against a pre-`0004` dump it correctly reports a mismatch; against production it must be read, not overridden | GP-05 |
| Notification delivery confirmed in production, per lead | GP-05 records what the mail server said for each lead, which makes the GP-01 S8 gate checkable rather than assumed — but only once SMTP is actually configured there. **`sent` means accepted by the mail server, never confirmed inbox delivery** | GP-05 |

---

## Execution batches

### Batch 1 — Production Recovery & Development Baseline · **COMPLETE**

Scope: GP-01. Verified live production, resolved both prior deployment blockers, confirmed
repo/production parity, security readiness classified, gaps assessed, roadmap produced.
Deliverables: the three documents in `docs/growth-platform/`.
**Exit:** owner approval of this baseline + decisions on GP-01 §8 items 1–6.
**Open blockers:** S1, S2, S3 — all owner-side.

### Batch 2 — Public Website Upgrade · **COMPLETE, awaiting approval**

Ran in three parts.

**GP-02 — token and UI/UX upgrade.** Day Mode surface hierarchy, token layer extended
(typography scale, section rhythm, container, four-step shadows, focus), 7 of 23 components
touched. See `GP-02-IMPLEMENTATION-REPORT.md`. **Technical work accepted; visual
implementation rejected by the owner as token-level only.**

**GP-02A — substantial visual redesign.** Compositional rework of Hero, Services, About,
How We Work and Footer, and a reconsidered Day Mode in which the hero, process and
consultation bands are genuinely light rather than dark bands with light cards between
them. 14 files, +1,079/−311. Page height changed in all 16 language × theme × width
combinations. A real regression was found and fixed: the Day Mode header measured 1.10:1
against the new light hero and now measures 13.20:1. See
`GP-02A-VISUAL-REDESIGN-REPORT.md`.

**GP-02B — business architecture and showcase.** Three-pillar positioning and the approved
hero headline and tagline; a 19-section registry with conditional rendering; typed content
contracts; 13 data-driven business components covering products, projects, case studies,
industries, technology, why-us, insights, team, announcement and final CTA; and a
development-only showcase preview with labelled synthetic fixtures, guarded four ways and
verified to return 404 in production. 17 files, +1,424/−340. Two real contrast defects in
the new components were found and fixed. See `GP-02B-IMPLEMENTATION-REPORT.md`,
`GP-PUBLIC-WEBSITE-ARCHITECTURE.md`, `GP-CONTENT-ENTITY-CONTRACTS.md` and
`GP-CMS-CONTROL-MATRIX.md`.

Verified across all three: WCAG AA in both themes and languages (homepage 87–89 nodes per
combination, preview 209), no horizontal overflow at 360/768/1280/1920, warm lab LCP
388/432 ms, 49/49 unit tests, Webpack production build clean.

Original scope statement follows.

Scope: GP-02. Extend the existing 597-line token system and 23 components — **do not
replace them.** Visual hierarchy, typography and spacing consistency, mobile behaviour at
360/768/1280/1920 px, repeat CTA strategy, stronger trust signals, measured accessibility
and Core Web Vitals.
DB changes: none. Dependencies: Batch 1 approval.
**Exit:** WCAG 2.1 AA on the landing page; warm LCP < 2.5 s; both themes pass contrast;
no regression in the 49 passing tests.

### Batch 3 — Professional Admin Panel Redesign

Scope: GP-03. Grow 5 components into a documented system: table with filter/sort/pagination,
form system with inline validation, modal, toast, tabs, empty states, skeletons, dashboard
widgets, responsive shell.
DB changes: none. Dependencies: Batch 2 token decisions.
**Input (new, from GP-02B):** `GP-CMS-CONTROL-MATRIX.md` specifies the 22 shared admin
components and the 17 managers that consume them. GP-03 must consume that matrix rather
than re-deriving the inventory. Build the **destination picker** early: resolving CTA and
navigation targets only to existing published routes is what makes "no broken links"
structural rather than a matter of care.
**Exit:** component inventory documented; every existing admin list migrated to the shared
table; panel usable at 768 px; the Section Manager board exists.
**Sequencing note:** this precedes Batches 4–7 deliberately. Fifteen modules render through
this panel; building it after them guarantees rework.

**Status: complete, pending owner visual approval.** All exit criteria met. The admin was
rebuilt around a sidebar shell with eight navigation groups; every list runs on one table
primitive; every form on one form system; the destination picker was built first and is
covered by 24 unit tests. Verified at 360/768/1280/1920 in both themes with no horizontal
overflow, and 261 text nodes per theme measured for WCAG AA contrast with zero failures —
two genuine contrast defects were found in the process and fixed. The Section Manager
board is a read-only development preview: section order and visibility have no table to
persist to, and the brief forbids presenting temporary state as saved configuration.
See `GP-03-IMPLEMENTATION-REPORT.md`.

### Batch 4 — Business Showcase, Media & Website CMS · **COMPLETE (incl. GP-04A hardening), awaiting approval**

Scope: GP-04, GP-05 extensions, GP-06, GP-07, GP-08 — **all delivered inside GP-04**,
because products, projects, case studies and media are entities of one CMS and separate
modules would have duplicated its persistence and its screens.

**Delivered 2026-12-12.** 19 tables and 2 derived views in one checksummed additive
migration; a central media library built first; a persistent homepage builder with
per-section properties gated by what each component honours; hero, navigation,
reusable-CTA, closing-CTA and footer managers; nine business entities on one
descriptor-driven editor; eight new public routes in both languages with per-record SEO,
hreflang and published-only sitemap entries; an authenticated draft preview.

**Exit criteria met.** The owner can publish a product, a project and a case study and
reorder, hide or restyle any homepage section without a deploy; publishing the first
record of a type makes its section and its detail page appear with no code change; a
collection route with no records says so plainly rather than 404ing or promising content.
Verified end to end through the admin UI against a Webpack production build: 85 Playwright
tests passed, 0 failed. See `GP-04-IMPLEMENTATION-REPORT.md`.

**GP-04A — hardening, 2026-12-12.** Six fixes against the delivered CMS, completed as
GP-04A-R. Two further additive migrations: `0002-process-steps` moves the "How it works"
wording out of the application and into owner content, carried over verbatim;
`0003-media-derivatives` records responsive renditions. Uploaded images are now decoded,
stripped of EXIF, GPS, device and author data, re-encoded as WebP and given narrower
renditions, with `sharp` pinned as an explicit production dependency. One
publication-isolation defect was corrected: replacing the file behind a published asset
used to change the live site at upload time, and is now refused. The backup *restore* is
proved, by a verifier that creates its own throwaway cluster rather than needing a
privileged role. Final state: 156 unit/component/integration/security tests and 112
Playwright tests passing against a Webpack production build, 0 failed; typecheck and lint
clean. See `GP-04A-HARDENING-REPORT.md`.

**Open from this batch:**

- The **production migration** — now three migrations — is written but unexecuted and
  needs owner approval (`GP-04-PRODUCTION-MIGRATION-PLAN.md`).
- A **production** backup and restore proof remains a release gate. The local procedure is
  proved; production has not been contacted.
- `sharp` must be installed on the host, and is verified by resolution only, not by
  deployment.
- `zod < 4.6.6` (high, GHSA-mrhx-c7xc-m3w5) — pre-existing, unrelated to GP-04A, fixed by
  a major version bump.
- **Nothing in Batch 4 is staged or committed.** A Git checkpoint commit needs approval.
- ~~Two inactive test FAQ records await an owner decision.~~ Deleted 12 Dec 2026 under
  owner authorisation; FIX-06 closed (`GP-04A-HARDENING-REPORT.md` §10).
- The site still has no owner-authored products, projects or case studies, because
  fabricating them was out of scope.

Superseded: this batch previously recorded that the restore proof needed a database role
with `CREATEDB`. It does not.

#### Original plan, for the record
Order within the batch: **GP-08 media first** (everything else depends on it), then GP-04
section controls and the business entity tables, then the collection and detail routes.
DB changes: `page_sections`; `slug`/`sort_order`/`hero_image_id` on `services`; and the
13 business entity tables specified in `GP-CONTENT-ENTITY-CONTRACTS.md` — product, project,
case study, industry, technology group, technology item, team member, insight,
announcement, why-us point, section config, CTA config, media reference. All additive.
**Scope note (new, from GP-02B):** the presentation components already exist and accept the
*plain* content types. GP-04 implements tables, resolvers and admin forms — it must **not**
rebuild those components. The resolvers are what enforce the confidentiality and
verification rules: null a project's `clientName` unless `client_permission` is set, drop
CTAs with no destination, and apply the announcement window server-side.
**Exit:** owner can publish a product, a project and a case study, and reorder/hide any
landing section, without a deploy; publishing the first record of a type makes its section
appear with no code change; no route ships before it has content.

### Batch 5 — Lead Capture, CRM & Qualification · **COMPLETE (GP-05), awaiting approval**

Scope: GP-09 extensions, GP-10, essential **GP-12** attribution — all delivered in GP-05.

**Delivered.** One pipeline on `inquiries`: an eleven-stage lifecycle with centralized
transition validation, ownership with history, a deterministic seven-criterion qualification
score with published weights and a reason-bearing override, follow-up tasks in `Asia/Dhaka`,
an append-only activity timeline, notification delivery records, a filterable server-side
lead list, a bounded pipeline board, and CRM metrics with written definitions. Lead capture
gained eight conversion intents with contextual preselection from every detail page, through
one form, with the claimed record reference validated server-side. Attribution is persisted
per lead with a provenance classification, and `unknown` is never reported as direct.

DB changes: migration `0004-lead-management` — 23 additive columns on `inquiries` plus
`lead_activities`, `lead_tasks`, `lead_attribution`, `lead_notifications`. `status` retained
as a projection of `stage`. Nothing dropped, truncated or reseeded. **Applied locally only.**

**Exit criteria met:** a lead from a tagged URL stores all five `utm_*` values plus the
referring host and both paths; leads are filterable by campaign; every lead can carry an
owner and a next action; pipeline counts reconcile with `inquiries` because they are the
same rows.

**Still gating a paid campaign** (none closed by GP-05): the production migration of
`0001`–`0004`, production SMTP configured and verified, credential rotation, trusted ingress
for rate limiting, and the open `zod` advisory. See
`GP-05-PRODUCTION-MIGRATION-PLAN.md` §8.

#### Original plan, for the record

> DB changes: attribution columns + `score`, `owner_id`, `qualified_at`,
> `next_follow_up_at`, `lost_reason` on `inquiries`; new `lead_activities`.
>
> What shipped instead keeps `lead_attribution` as its own table rather than ten more
> columns on `inquiries` (attribution is written once and then only read, and the absence of
> a row is the honest answer for a pre-GP-05 lead), and adds `lead_tasks` and
> `lead_notifications`, which the original plan did not name but the brief's follow-up and
> notification-status requirements need.

### Batch 6 — Marketing & Visitor Intelligence · **COMPLETE (GP-06), awaiting approval**

**Hard dependency (GP-02 correction): consent infrastructure from GP-17 must ship before
any GP-13 tracking integration begins.** Honoured: GP-06.1 shipped first and its eight-check
acceptance gate was proved passing before any optional tracking was switched on.

Delivered: GP-17 consent prerequisite, GP-11 visitor intelligence, the session-level
remainder of GP-12, and the GP-13 adapter layer with every destination disabled — including,
after the owner's correction authorization of 2026-12-16, a functional server delivery transport
(GAP-06-01) and a consent-controlled browser tag runtime (GAP-06-02), both verified locally
against intercepted requests and local stub servers, plus two further defects found while
verifying them: `mode = 'test'` had behaved identically to `disabled`, and no event was mapped
for any destination because every stored `event_map` was empty.
DB changes delivered: migrations 0005 (consent), 0006 (visitors, sessions, events, lead
association, attribution continuity) and 0007 (integrations, deliveries, campaign links) —
eleven tables, 43 in total, none destructive.
**Exit, as met:** nothing optional runs before consent; a refusal and a withdrawal both leave
no identifier; the browser and server conversion paths share a deduplication id; the
pseudonymous id carries no personal data and is not called anonymous.
**Not met, and not in scope:** external account approvals, live tag activation and any real
platform event. Those are production activation steps, listed in
GP-06-PRODUCTION-ACTIVATION-CHECKLIST.md with their owner, platform, deploy and review gates.

### Batch 7 — Analytics, SEO, Communication & Security · **COMPLETE (GP-07), awaiting approval**

Delivered: GP-14 (five date-ranged report screens), GP-15 (SEO workspace, structured data,
redirect registry), GP-16 (communication centre, bilingual templates, notification centre —
mock transport only), GP-17 identity/roles/permissions/audit and the S4–S7 security work.
**GP-18 was not approved and was not built** — there is still no blog.
Migrations: `0008`–`0012`, all additive. `message_log` became `lead_communications`,
`audit_log` became `admin_audit_log`; `posts` and `post_tags` do not exist.
The zod 3 → 4 migration was done as its own reviewed change, not with `npm audit fix --force`.
**Exit, as met:** reports cover a selectable range with a comparable previous window and
state every denominator; every public URL has editable metadata with a documented fallback;
a failed send is recorded and visible, and nothing claims inbox delivery; S4, S6 and S7 are
closed, and S5 is implemented but **unverified on the production host**.
**Deliberately out of scope and still absent:** revenue, spend and ROAS figures; bulk email;
scheduled follow-up sequences; WhatsApp or SMS dispatch; a blog; a landing-page builder.
Documented in the ten `GP-07-*.md` documents.

### Batch 8 — Final Testing & Production Release

Scope: full regression, accessibility and performance audit, security re-verification,
production cutover.

**GP-08.1 — final local release preparation: COMPLETE (2026-12-18).** The owner's approved
dashboard visibility adjustment (`dashboard.company_metrics`), the authorized local GP-07
checkpoint commit, the frozen release-candidate archive, and the five GP-08 production
documents. It authorized nothing else: GP-08.2 preflight, GP-08.3 credential remediation,
GP-08.4 rehearsal, GP-08.5 production migration, GP-08.6 deployment, GP-08.7 live verification
and GP-08.8 campaign readiness are **each separately gated** and none is implied by GP-08.1.
See GP-08-RELEASE-CANDIDATE-MANIFEST.md.
Must also resolve **S9**: `npm test` fails as a harness error while `npm run test:vm` passes
49/49. CI cannot depend on `npm test` until this is fixed or the vmThreads pool is made the
default.
**Exit:** all tests green through a single documented command; S1–S7 closed; production
verified on every route; rollback procedure rehearsed against
`docs/engineering/BASELINE_AND_RECOVERY.md`.

---

## Critical path

```
Batch 1 (done) → owner blockers S1–S3
                      ↓
        Batch 3 admin design system ──┐
                      ↓               │
        Batch 2 public UI/UX          │  (parallel-capable)
                      ↓               │
                 Batch 4 ─────────────┘   GP-08 media first
                      ↓
                 Batch 5   ← GP-12 attribution: campaign becomes measurable
                      ↓
                 Batch 6   ← external account approvals gate this
                      ↓
                 Batch 7 → Batch 8
```

Batches 2 and 3 can run in parallel if the token decisions in Batch 2 are settled first.
Batches 4–8 are strictly sequential on their stated dependencies.

---

## Standing constraints

Carried from `RB_DEVELOPMENT_BASELINE/06_ENGINEERING_GOVERNANCE.md` and the GP-01 brief:

- No destructive migration. Every schema change additive and idempotent.
- No TLS weakening, ever — including to fix a connectivity failure.
- No credential in any document, log, commit or report.
- No `npm audit fix --force`.
- No production database write without explicit owner authorization.
- No tracking script installed, and no customer data sent to a third party, before GP-17
  consent exists.
- Reuse before rebuild. Working functionality is not replaced without a stated reason.
- Each batch stops for owner approval before the next begins.

---

## Recommended GP-02 scope — for approval

Confined to the existing design language; no new entity, no schema change.

1. **Conversion-first hero rework** — clearer value proposition and primary CTA, using
   existing `Hero.tsx` and the current token system.
2. **Repeat CTA strategy** — CTA after Services, after Testimonials, and at the funnel end,
   so a long scroll always has a nearby conversion point.
3. **Typography and spacing pass** — one scale applied consistently across all 23
   components; remove one-off values.
4. **Mobile behaviour** — verified at 360, 768, 1280 and 1920 px; fix the tap targets,
   overflow and stacking issues found.
5. **Trust signal block** — client logos, credentials and certifications, driven by existing
   settings plus the three publish toggles; no new table.
6. **Measured accessibility and performance** — Lighthouse and axe baseline recorded, then
   WCAG 2.1 AA contrast and keyboard-path issues fixed in both themes. **This is the one
   item GP-01 could not verify and should be measured before it is designed around.**
7. **Cold-start investigation** — production `/` took 4.1 s cold and 0.7 s warm. Determine
   whether this is Hostinger cold start or page weight before any optimisation is attempted;
   the fix differs entirely between the two causes.

Explicitly **not** in GP-02: products, portfolio, case studies, blog, media library, any
admin change, any tracking script. Those are Batches 4 and 6.
