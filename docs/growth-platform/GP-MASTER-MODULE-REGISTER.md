# GP Master Module Register

**Release:** Campaign Ready Release v1.0 · **Baseline:** `6cca45f` · **Updated:** 2026-12-14

Maps the 18 Growth Platform modules against code that exists today and against the
**suspended** Business OS plan. Status values: **Implemented** · **Partial** · **Missing**.

> The Business OS roadmap (`RB_REQUIREMENTS_BASELINE/`, `RB_DEVELOPMENT_BASELINE/`) is
> **suspended, not cancelled**. Every GP module below either reuses a Business OS
> requirement or defers it. Nothing is deleted.

> **Updated 2026-12-11 (GP-02B).** The owner approved expanding the public site from a
> research-consultancy landing page into a research, intelligence and technology business
> website, on three pillars: Research (Knowledge & Discovery), Intelligence (Data & AI) and
> Technology (Software & Innovation). GP-02 is now delivered in three parts — GP-02
> (tokens), GP-02A (visual redesign) and GP-02B (business architecture) — and GP-04 grows to
> cover the new content entities. See `GP-PUBLIC-WEBSITE-ARCHITECTURE.md`,
> `GP-CONTENT-ENTITY-CONTRACTS.md` and `GP-CMS-CONTROL-MATRIX.md`.

> **Updated 2026-12-12 (GP-04).** The CMS is built. GP-04 delivered GP-06 (products),
> GP-07 (portfolio and case studies) and GP-08 (media library) as part of itself, because
> all three are entities in one descriptor-driven CMS and separate implementations would
> have duplicated its persistence and its screens. Those three entries now record what was
> built and where. Batch 4 is therefore complete apart from GP-05's service detail pages,
> which GP-04 also delivered. See `GP-04-IMPLEMENTATION-REPORT.md`.

> **Updated 2026-12-12 (GP-04A).** Six fixes against the delivered CMS, completed as
> GP-04A-R. Three of GP-04's recorded gaps are now closed: image processing exists
> (upload-time metadata stripping, WebP re-encoding and responsive renditions, migration
> `0003`), the process-step wording is owner content (migration `0002`), and the backup
> **restore** is proved without granting the application role any privilege. One
> publication-isolation defect in media replacement was found and corrected. See
> `GP-04A-HARDENING-REPORT.md`.

> **Updated 2026-12-14 (GP-05).** The CRM is built. GP-05 delivered **GP-09** (lead capture
> and forms), **GP-10** (lead CRM and qualification) and the lead-level half of **GP-12**
> (marketing attribution), on one pipeline: migration `0004` extends `inquiries` rather than
> adding a competing `leads` table, and `inquiries.status` becomes a projection of the new
> `stage`. Those three entries record what was built and where. Session-level attribution,
> visitor intelligence and every advertising-platform integration remain deferred, and the
> figures that would need them are shown as unavailable rather than estimated. See
> `GP-05-IMPLEMENTATION-REPORT.md`.

> **Updated 2026-12-15 (GP-06).** Marketing and visitor intelligence is built, consent first.
> GP-06 delivered the **GP-17 consent prerequisite** (three categories, optional ones denied by
> default, enforced on the server), **GP-11** (first-party visitor and session intelligence), the
> session-level half of **GP-12**, and the adapter layer of **GP-13** — six advertising and
> analytics destinations that all ship disabled, with no account connected and no event ever
> transmitted. Migrations 0005, 0006 and 0007 add eleven tables, none of them destructive. Ten
> marketing screens report only what this database holds; impressions, clicks, spend, cost per
> lead, cost per acquisition, ROAS and revenue are shown as not connected rather than
> estimated, and no acceptance rate is reported because measuring it would mean tracking the
> visitors who refused. See GP-06-IMPLEMENTATION-REPORT.md.

---

## Status summary

| | Count |
|---|---|
| Implemented | 3 |
| Partial | 5 |
| Missing | 10 |

Database tables today: **32** — 7 at the GP-01 baseline, plus 19 from migration `0001`,
plus `schema_migrations` from the runner, plus `process_steps` from `0002`, plus four from
`0004` (`lead_activities`, `lead_tasks`, `lead_attribution`, `lead_notifications`). The counts in
the table above are unchanged from the GP-01 baseline assessment and are not re-scored
here. Estimated new tables for the full register: **22–24** — the
original 9–11 plus 13 for the business content entities (product, project, case study,
industry, technology group, technology item, team member, insight, announcement, why-us
point, section config, CTA config, media reference).

---

## GP-01 — Production & Deployment Recovery · **Implemented**

**Exists:** Webpack production build; verified-TLS Aiven connectivity via `sslOptions()` with
`DATABASE_CA_CERT` / `DATABASE_CA_CERT_FILE`; security headers in `next.config.mjs`;
idempotent `db/schema.sql` + `scripts/migrate.mjs`; `scripts/cloud-preflight.mjs`,
`verify-r2.mjs`, `verify-smtp.mjs`.
**Reusable:** all of it.
**Missing:** `output: 'standalone'`; HSTS header; automated backup evidence.
**DB changes:** none. **Dependencies:** none. **Priority:** P0 — done bar owner items.
**Acceptance:** all public routes 200, `/admin` → 307, DB-driven content renders, no
weakened TLS. **Met** (see GP-01 report §2), subject to blockers S1–S3.

## GP-02 — Public Website UI/UX · **Implemented** (GP-02 · GP-02A · GP-02B)

Delivered in three parts. GP-02 extended the token system; **GP-02A** was the visual
redesign after the owner rejected GP-02's visuals as token-level only; **GP-02B** added the
business architecture, positioning and showcase components.

**Exists:** the token system with `:root`/`.dark` themes and a Tailwind 4 `@theme inline`
block, extended in GP-02A with the feature-band system; bilingual `/` and `/en`;
`prefers-reduced-motion`; recomposed Hero, Services, Process, About, Footer, Header;
plus the GP-02B business layer — a 19-section registry with conditional rendering
(`src/lib/content/sections.ts`), typed content contracts (`src/lib/content/types.ts`),
and 13 data-driven business components in `src/components/site/business/` covering
products, projects, case studies, industries, technology, why-us, insights, team,
announcement and final CTA.
**Reusable:** all of it — **extend, do not replace**. GP-04 supplies data to the existing
components rather than rebuilding them.
**Missing:** collection and detail routes (`/products`, `/projects`, `/case-studies`,
`/solutions`, `/insights`, campaign pages) — specified in
`GP-PUBLIC-WEBSITE-ARCHITECTURE.md` §5 but not built, because no route may ship before it
has content; grouped mega-menu navigation, which waits on those routes.
**DB changes:** none in GP-02/A/B. The entity contracts are implemented by GP-04.
**Dependencies:** GP-04 for every record-backed section.
**Priority:** P0 — done, pending owner approval of GP-02B.
**Acceptance:** WCAG 2.1 AA; LCP < 2.5 s warm; both themes pass contrast; no horizontal
overflow at 360/768/1280/1920 px; keyboard reachable. **Met** — homepage 87–89 text nodes
per language/theme and preview 209 per combination, all AA; LCP 388 ms / 432 ms warm.

## GP-03 — Admin Panel Design System · **Implemented**

**Delivered:** a sidebar application shell with eight navigation groups; a design-token
layer for the admin with working dark mode; an advanced data table (search, sort,
configurable columns, paging, row actions, card layout below `md`); a form system with
grouped sections, bilingual fields, inline validation display and one action bar; dialog
with real focus management and type-to-confirm; toast, inline message, empty, loading,
error and "not tracked" states; status chips in six measured tones; a destination picker
that can only produce links to routes that exist; a media-reference picker. Every existing
admin screen was rebuilt on it, and the dashboard was rebuilt on real database figures
with four metrics shown as unavailable rather than zero.

**Removed:** `Shell.tsx`, `NavLink.tsx`, `ui.tsx` — all superseded, no capability lost.
**Not built:** persistence for section order and visibility (needs a schema change, GP-04);
a media library and upload path (public uploads are out of scope by instruction).
**DB changes:** none. **Dependencies:** none — unblocks GP-04 to GP-18.
**Evidence:** `GP-03-IMPLEMENTATION-REPORT.md`, `GP-ADMIN-DESIGN-SYSTEM.md`,
`GP-ADMIN-COMPONENT-INVENTORY.md`, `evidence/gp03-admin-before`, `evidence/gp03-admin-after`.
**Priority:** P0 — done, pending owner approval.

## GP-04 — Website CMS & Section Controls · **Implemented**

**Built:** 19 tables, 2 derived views, 21 additive columns on `services`, in one
checksummed migration (`0001-cms-foundation`). A central media library. A persistent
homepage page builder with per-section properties. Hero, navigation, reusable-CTA, closing
CTA and footer managers. Nine business entities on one descriptor-driven list screen and
one descriptor-driven editor. Eight new public routes in both languages with per-record
SEO, hreflang and published-only sitemap entries. An authenticated draft preview.
**Publishing model:** the live columns are the draft; `published_snapshot JSONB` is what
the public reads; one public reader (`publishedRows`) and no second path. Unpublishing
clears the snapshot, which is why it also empties the sitemap, the collection page and the
media permission view at the same moment.
**Reusable:** `src/lib/cms/schema.ts` descriptors — a new entity is a descriptor plus a
table, not a new screen. `SECTION_CAPABILITIES` in `src/lib/cms/page.ts` — a property is
offered only where a component honours it.
**Not built:** insights records (GP-18); campaign pages.
**Closed by GP-04A:** process-step wording is now owner content (migration `0002`), and
image processing exists (migration `0003`) — both were listed here as not built.
**DB changes:** as above, additive only. `settings` was **not** extended: business
identity and contact stay there, and nothing moved.
**Dependencies:** GP-03. **Priority:** P1 — Batch 4. **Delivered:** 2026-12-12.
**Acceptance met:** the owner can reorder, hide and restyle every homepage section without
a deploy; the public page reflects a publish immediately; publishing the first product,
project or case study makes its section and its detail page appear with no code change; a
project's client name stays hidden unless permission is recorded; an unverified result
carries its verification note. All verified end to end through the admin UI against a
production build — `GP-04-IMPLEMENTATION-REPORT.md` §5.
**Evidence:** `GP-04-IMPLEMENTATION-REPORT.md`,
`GP-04-DATABASE-MIGRATION-REGISTER.md`, `GP-04-CMS-USER-GUIDE.md`,
`GP-04-MEDIA-SECURITY-AND-STORAGE.md`, `GP-04-PRODUCTION-MIGRATION-PLAN.md`,
`tests/e2e/gp04-owner-workflow.spec.ts`, `tests/e2e/gp04-public-pages.spec.ts`,
`GP-04A-HARDENING-REPORT.md`.
**GP-04A additions:** 3 migrations in place of 1; `process_steps` (28 tables in total);
`media_assets.derivatives`; the image pipeline; 76 new tests across 7 files; the restore
procedure proved. Suite: 156 unit/component/integration/security tests and 112 passing
Playwright tests against a Hostinger-compatible production build.
**Open:** nothing in GP-04 or GP-04A is staged or committed. Production migration, a
production restore proof, the `zod` advisory and a Git checkpoint commit remain release
gates — `GP-04A-HARDENING-REPORT.md` §13. The two inactive test FAQ records were deleted
on 12 Dec 2026 under owner authorisation, closing FIX-06.

## GP-05 — Service Management · **Implemented**

**Exists:** full bilingual CRUD, `services` table with `summary_bn/en`, `features_bn/en`
(TEXT[]), numeric `starting_price`; `starting_price_text_v1` retained for v1 reference;
admin list + detail routes.
**Reusable:** this was the reference pattern; GP-04's descriptor layer now is.
**Completed in GP-04:** slug-addressable detail pages at `/services/<slug>` and
`/en/services/<slug>`, media attachment from the central library, deliverables, related
services, a reusable CTA, per-service SEO, and a published snapshot so an edit to a live
service no longer reaches visitors before it is published.
**Extended, not rebuilt:** the GP-04 fields are a second form on the same screen with its
own action. The original form, its validation schema, its save action and the inquiry
relationship are untouched, and `is_active` remains the single visibility switch.
**DB changes:** 21 additive columns; see `GP-04-DATABASE-MIGRATION-REGISTER.md` §2.3.
**Acceptance met:** existing behaviour preserved — the owner's four services render as
before and now also have detail pages and sitemap entries.

## GP-06 — Product Management · **Implemented in GP-04**

**Built:** the `products` table, the admin screens, and the public collection and detail
routes in both languages. Delivered by GP-04 rather than as a module of its own, because
it shares one descriptor-driven editor with eight other entities — a separate
implementation would have been the duplicate architecture GP-04 was told not to create.
**Beyond the original scope:** gallery, approved external demo video, availability state,
pricing model, and a switch for whether a price is shown at all. Nothing is sold on the
site; a price is information and the button opens a conversation.
**Acceptance met:** CRUD in both languages, public listing and detail, draft and published
states — verified in `tests/e2e/gp04-owner-workflow.spec.ts`.
**Remaining:** owner content. No product records exist.

## GP-07 — Portfolio & Case Studies · **Implemented in GP-04**

**Built:** `projects` and `case_studies` as separate tables, with a case study able to
link to a project and read its title, client, sector, cover and technology from it, so the
two can never tell different stories. Admin screens and public collection and detail
routes in both languages.
**Confidentiality:** a project's client name is stored but published only when written
permission is recorded; otherwise the page shows the sector. Verified by test: the recorded
name is absent from the public response.
**Outcome figures:** a case study's outcome figures are published together with the note on
how they were verified. A number with no explanation is not presented as a fact.
**Acceptance met:** CRUD, public listing and detail, at least one measurable outcome field,
both themes and both languages at 360 / 768 / 1280 / 1920 px —
`tests/e2e/gp04-public-pages.spec.ts`.
**Remaining:** owner content. No project or case-study records exist.

## GP-08 — Media Library · **Implemented in GP-04**

**Built:** `media_assets`, the library at `/admin/media`, an in-form picker fed by a
read-only admin API, upload / replace / remove, folders, search, and ALT text held once per
asset in both languages. Built **first** within GP-04, before the entities that reference
media, so nothing had to be retrofitted.
**Reused as planned:** the existing R2 storage layer and the private-delivery pattern. The
inquiry attachment namespace (`inquiries/`) and the website media namespace (`media/`) are
separate by prefix, by route and by permission check.
**Permission is derived, not stored:** the `published_media` view computes, on every
request, which asset ids a visitor may fetch, from the published snapshots. An asset is
public only while a published record uses it. Knowing the URL is not enough —
`/api/media/<id>` returns 404 to an anonymous caller for an unused asset.
**Deviation:** ALT text is prompted and warned about, not required. A decorative image
correctly has none; see `GP-CMS-CONTROL-MATRIX.md` §6.
**Completed in GP-04A (FIX-02):** this entry previously read "Not built: image variants.
Nothing is resized, re-encoded or stripped of EXIF data." An upload is now decoded,
stripped of EXIF, GPS, device, author, IPTC and XMP data, re-encoded as WebP, bounded in
size and given narrower renditions recorded in `media_assets.derivatives` (migration
`0003`); `srcset` is emitted on the public page and widths are served at `?w=`. The
uploaded bytes are discarded. `sharp` is now a pinned, explicit production dependency.
**Also corrected in GP-04A:** replacing the file behind a **published** asset used to
change the live site at upload time, bypassing the draft/published lifecycle, because a
snapshot stores the media id. It is now refused, with the lifecycle-respecting route named.
**Still not built:** rendition variants for animations, and any processing of PDFs or of
assets uploaded before `0003` — each a deliberate decision, recorded in
`GP-04-MEDIA-SECURITY-AND-STORAGE.md` §4A.
**Acceptance met:** upload once and reuse anywhere; private objects never publicly
addressable — including every rendition width.
**Evidence:** `GP-04-MEDIA-SECURITY-AND-STORAGE.md`, `GP-04A-HARDENING-REPORT.md` §4,
`tests/unit/gp04a-image-pipeline.test.ts`, `tests/security/gp04a-media-security.test.ts`,
`tests/integration/gp04a-media-delivery.test.ts`, `tests/e2e/gp04a-media-pipeline.spec.ts`.

## GP-09 — Lead Capture & Forms · **Implemented in GP-05**

**Exists:** `POST /api/inquiries` — Zod validation, honeypot (`website` → fake ref
`RB-0000-0000`, no write), 5-per-10-min IP rate limit, single `transaction()`, unique
`ref_code`, file attachments, bilingual error messages, mail after commit via
`Promise.allSettled` so SMTP failure cannot lose or duplicate a lead.
**Delivered by GP-05:** eight conversion intents (`src/lib/crm/intents.ts`); contextual
preselection from every service, product, project and case-study detail page, the homepage
sections and the existing consultation CTA, all through **one** form; server-side validation
of the claimed record reference, which resolves only published records and drops an
unresolvable one rather than rejecting the enquiry; progressive disclosure of the budget and
timeline fields by intent; attribution persisted (see GP-12).
**Preserved unchanged:** every guarantee above, plus the reference-code behaviour and the
"saved independently of email" rule.
**Still out of scope:** multi-step forms; public customer uploads (deliberately disabled).
**DB changes:** migration `0004` — see GP-10 and `GP-05-CRM-DATA-MODEL.md`.
**Evidence:** `tests/e2e/gp05-crm-workflow.spec.ts`, `tests/unit/gp05-crm-core.test.ts`,
`GP-05-IMPLEMENTATION-REPORT.md`.

## GP-10 — Lead CRM & Qualification · **Implemented in GP-05**

**Exists after GP-05:** one pipeline, on `inquiries`. Eleven-stage lifecycle with centralized
transition validation (`src/lib/crm/lifecycle.ts`); non-linear moves and controlled reopening;
mandatory reasons for on-hold, lost and disqualified; ownership with history; a deterministic
seven-criterion qualification score with published weights, a breakdown, bands and a
reason-bearing override; follow-up tasks with overdue/today/week views in `Asia/Dhaka`; an
append-only activity timeline with system and hand-written events distinguished; notification
delivery records; a lead list with ten server-side filters and pagination; a bounded pipeline
board; and CRM metrics with written definitions.
**DB changes delivered:** migration `0004-lead-management` — 23 columns on `inquiries`, plus
`lead_activities`, `lead_tasks`, `lead_attribution` and `lead_notifications`.
`status` is retained as a projection of `stage`, written in one place.
**Not implemented, by instruction:** bulk actions, CSV export, AI or predictive scoring,
scheduled outbound reminders (no background job runner exists). Per-record access isolation
was out of GP-05's scope — assignment recorded responsibility only — and **is now enforced**
by GP-07.4: see `GP-07-IDENTITY-ROLES-AND-PERMISSIONS.md`.
**Dependencies met:** GP-03 design system reused throughout; GP-12 attribution delivered
alongside. **Acceptance:** pipeline counts reconcile with `inquiries` because they are the
same rows; every lead can carry an owner and a next action; nothing claims an outcome that
was not recorded.
**Evidence:** `GP-05-IMPLEMENTATION-REPORT.md`, `GP-05-CRM-DATA-MODEL.md`,
`GP-05-LEAD-LIFECYCLE-AND-QUALIFICATION.md`, `GP-05-CRM-USER-GUIDE.md`.

## GP-11 — Visitor Intelligence · **Implemented in GP-06.2**

**Delivered:** `visitors` (random pseudonymous UUID, created only after analytics consent),
`visitor_sessions` (30-minute configurable inactivity timeout, five UTM fields, referring host,
landing path, provenance, nullable paid-click ids), `analytics_events` (13 registry events,
allowlisted properties, server timestamps, unique `event_id`), `lead_visitors` (one row per
lead), in migration `0006`. Collection runs through one first-party endpoint with same-origin,
size, batch and rate limits, and server-side consent enforcement.
**The distinctions that were the point:** the identifier is random and `httpOnly`, never
derived from an IP address and never a fingerprint; no session exists before consent; a
withdrawal deletes both the records and the two cookies; the four lead populations (tracked,
untracked, campaign-attributed-unassociated, historical unknown) are counted separately and
"tracked" is never presented as "all visitors".
**Deliberately absent:** fingerprinting of any kind, cross-site matching, session replay,
heatmaps, free-text event properties, and any reconstruction of unconsented browsing.
**Evidence:** `GP-06-VISITOR-INTELLIGENCE-DATA-MODEL.md`,
`GP-06-EVENT-REGISTRY-AND-ATTRIBUTION.md`, `tests/unit/gp06-analytics.test.ts`,
`tests/e2e/gp06-consent-gate.spec.ts`.

## GP-12 — Marketing Attribution · **Lead-level attribution implemented in GP-05**

**Was:** `src/lib/campaign.ts` carried the five UTM values across navigation and discarded
them at submission. `grep -ci utm db/schema.sql` → 0.
**Delivered by GP-05:** persistence. `lead_attribution` stores the five UTM values, the
referring **host**, the landing path, the submit path and a `provenance` classification, one
row per lead, written at capture. A known value is never overwritten with an empty one, so a
campaign survives internal navigation, a language switch and the hop into the form. The lead
list filters by campaign, and `/admin/marketing/attribution` and
`/admin/marketing/campaigns` report coverage, provenance, source mix and leads per campaign
for a chosen period.
**The distinction that was the point:** `unknown` (nothing captured — every pre-GP-05 lead)
is never reported as `direct`. Zero-denominator rates render as "no leads in this period",
not 0%.
**Completed by GP-06.2:** session-level first and last touch, the paid-click identifiers
(`gclid`, `gbraid`, `wbraid`, `fbclid`, persisted only with marketing permission) and the
consent-gated visitor identifier. First touch is never overwritten; known attribution is never
overwritten with empty parameters; `unknown` is still never reported as `direct`. The
acquisition report states one attribution model — session touch — so no lead is counted twice
across models. Ad spend, impressions, clicks, cost per acquisition, ROAS and revenue remain
shown as unavailable, with the reason, rather than estimated: no authorized source exists.
**Still deferred:** cross-session stitching beyond one visitor identifier, and any
identity matching across sites.
**DB changes delivered:** `lead_attribution` plus `inquiries.source` / `source_detail` in
migration `0004`. Nothing was added to `inquiries` for session identity.
**Evidence:** `GP-05-CAMPAIGN-ATTRIBUTION-SPEC.md`, `tests/unit/gp05-crm-core.test.ts`,
`tests/e2e/gp05-crm-workflow.spec.ts`.

## GP-13 — Campaign & Tracking Integrations · **Implemented and locally verified in GP-06.3, none activated**

**Delivered:** `marketing_integrations` (six destinations — Meta Pixel, Meta CAPI, GA4, GTM,
Google Ads, Google Consent Mode — **all `disabled`**), `marketing_deliveries` (logical event id
+ destination unique, status/transport/failure vocabularies, attempt count, payload digest) and
`campaign_links`, in migration `0007`. Both runtime paths are functional: the server transport
executes real HTTP with a timeout, bounded retry, response classification, deduplication and
consent re-read between attempts, verified against a local HTTP server; and the browser runtime
(`TagRuntime`, `/api/marketing/tags`) really loads vendor libraries and dispatches events, with
every vendor host intercepted during verification. `mode = 'test'` builds the request and records
that it was not sent, which is distinct from `disabled`.
**Not delivered, and deliberately:** no live account connection and no real event transmitted —
no vendor host has been contacted. Google Tag Manager is partial (container loading implemented,
no container id to verify against); Google Ads server-side conversion upload, advanced matching,
enhanced conversions and offline uploads are deferred. Live delivery requires
`NODE_ENV=production` **and** `MARKETING_LIVE_DELIVERY=enabled` **and** a host on the one-entry
allow-list; the admin UI can set a destination only to `disabled` or `test`.
**The guarantees:** credentials are environment-variable names, never values — the column's
`CHECK` refuses a token; no admin field accepts HTML, JavaScript or a tag; no event maps to a
purchase or carries a monetary value; no customer identifier is in any payload; analytics and
marketing consent are mapped to separate Google signals; no pre-consent cookieless ping.
**Not claimed:** Meta-verified deduplication, Google platform certification, or production
advertising readiness. **External approval still required:** Meta Business, Google Ads.
**Evidence:** `GP-06-ADVERTISING-INTEGRATION-SPEC.md`,
`GP-06-PRODUCTION-ACTIVATION-CHECKLIST.md`, `tests/unit/gp06-analytics.test.ts`.

## GP-17 (consent prerequisite) — **Implemented in GP-06.1**

Three categories with the optional two denied by default, a signed server-side consent cookie,
server-side enforcement in every collection and delivery path, bilingual banner and preferences
dialog, footer withdrawal, versioned policy records, bounded retention settings, and an
eight-check runtime acceptance gate. The rest of GP-17 — users, roles, permissions, session
revocation and the audit log — was delivered in GP-07.4 and GP-07.5; see the GP-17 entry below.
**Evidence:** `GP-06-CONSENT-AND-PRIVACY-SPEC.md`,
`tests/unit/gp06-consent.test.ts`, `tests/e2e/gp06-consent-gate.spec.ts`.

## GP-14 — Analytics & Business Intelligence · **Implemented in GP-07.1**

Five report screens at `/admin/reports` over explicit Asia/Dhaka date ranges, each with the
same-length previous window for comparison: management overview, lead performance,
acquisition and demand, team workload, operations health.
**DB changes:** none. Read models over GP-05 and GP-06 data, reusing
`src/lib/crm/metrics.ts`, `src/lib/analytics/metrics.ts` and `INTEREST_KINDS`; no duplicate
metric definition and no competing dashboard — the relative-window dashboard stays, and the
difference between the two layers is documented.
**The guarantees:** every denominator and date basis is stated on the page; a zero
denominator renders as an em dash with its reason, never 0%; a change from zero carries no
percentage; every query is bounded by the range and the range is bounded to 400 days; no
report issues a query per row; `reports.view` is checked server-side before any query; no
report shows a customer name, address, phone number or requirement, and drill-downs enforce
record-level reach at their destination.
**Not produced, by anything:** revenue, profit, advertising spend, ROAS, CAC, customer
lifetime value, payment data, forecasts. The system holds no financial records and the
acquisition report says so where a spend figure would sit.
**Evidence:** `GP-07-BUSINESS-INTELLIGENCE-SPEC.md`,
`tests/unit/gp07-reporting-and-seo.test.ts`.

## GP-15 — SEO Management · **Implemented in GP-07.2**

One resolver (`src/lib/seo/resolve.ts`) decides every page's metadata through a documented
five-step fallback, and records the source of each decided field for the admin preview. Six
screens under `/admin/seo`: overview, site defaults, page metadata (eight managed routes with
a bilingual preview), per-route editor, the redirect registry, and diagnostics.
**DB changes (0010):** `seo_defaults`, `seo_pages`, `url_redirects`,
`url_redirect_revisions`; additive SEO columns on the four entity tables. Entity metadata
stays on the content record, edited where it always was.
**The guarantees:** a missing field is omitted, never generated; `bn`, `en` and `x-default`
alternates on every page with Bangla as x-default; `robots` emitted only when it restricts;
noindex-plus-sitemap refused; canonical and redirect destinations are same-site by CHECK, so
an open redirect is not expressible; the sitemap honours `in_sitemap`, `noindex` and
`sitemap_priority`, omits an empty collection, and drops detail pages with their collection;
structured data is one switch away from silent and carries the per-request CSP nonce.
**Not claimed:** no page is crawled, no search engine is contacted, no indexing status or
ranking is reported, and no rich result is promised.
**Deliberately absent from structured data:** AggregateRating, Review, ratingValue, offers,
Offer, price, priceRange, award, PostalAddress, hasCredential.
**Evidence:** `GP-07-SEO-AND-STRUCTURED-DATA-SPEC.md`, `GP-07-REDIRECT-REGISTRY.md`,
`tests/integration/gp07-redirects.test.ts`, `tests/unit/gp07-reporting-and-seo.test.ts`,
`tests/unit/policy-and-mail.test.ts`.

## GP-16 — Communication & Follow-up · **Implemented in GP-07.3 (mock-verified)**

The existing `src/lib/mail.ts` transport is reused unchanged. Four screens: the
communication centre, bilingual template management with revision history, delivery
diagnostics, and the notification centre; plus a compose-preview-send panel on the lead.
**DB changes (0009):** `email_templates`, `email_template_revisions`, `lead_communications`,
`admin_notifications`, `admin_notification_reads`. (0012) widens the lead-activity CHECK by
one value. `lead_notifications` from GP-04 is read, not replaced.
**The guarantees:** manual logs, actual dispatch, SMTP acceptance, failures and opened
contact links are structurally distinguishable — two CHECK constraints refuse any other
combination; **there is no `delivered` status anywhere**; a template is plain text with a
fixed placeholder registry and no expression syntax, so there is nothing to execute; header
injection is stripped from subjects and substituted values; the HTML part escapes both
customer values and the template's own text; a send is at-most-once by unique index; the
`comms_send` limit is 20/hour per administrator and fails closed; every action checks
record-level reach; no message body enters the audit log; notifications are addressed to one
person or to one permission, with per-administrator read state.
**Not claimed:** inbox delivery (not observable, and no screen implies it); real-time
notifications (there is no socket and no polling); scheduled reminders (nothing runs on a
timer). **No bulk or marketing email exists.**
**Live sending:** requires SMTP **and** `COMMS_LIVE_SEND=true`, which this batch does not
set. Every send in this batch used the mock transport. **No real customer communication was
sent.** SMTP credentials in production remain **UNVERIFIED**.
**Evidence:** `GP-07-COMMUNICATION-AND-TEMPLATES-SPEC.md`,
`tests/unit/comms-template.test.ts`, `tests/integration/gp07-communication.test.ts`,
`tests/integration/inquiry-route.test.ts`.

## GP-17 — Security & Privacy · **Implemented in GP-07.4 and GP-07.5**

Identity, roles, permissions, record-level lead scope, session revocation and an
append-only audit trail (0008); a PostgreSQL rate limiter, explicit proxy trust, a
nonce-based CSP and a diagnostics workspace (0011 and the proxy).
**The guarantees:** deny by default from one 37-permission registry; the owner role is
unique by partial index and the last active owner cannot be demoted, disabled or deleted —
by trigger, not only by application code; owner assignment is by lowest id, never by a name
or an email from a form; nobody can change their own role; `requireAdmin()` has no call
sites left; the lead scope is applied inside the query, and the attachment IDOR is closed;
every audit UPDATE is refused and DELETE only inside a retention run; the Zod advisory is
resolved by upgrade (`npm audit --omit=dev`: 0) with five dev-only advisories recorded as
**unresolved**; no raw IP is stored or used as an identity.
**Not claimed:** nothing about production is reported as healthy; Hostinger proxy behaviour
is **configured, unverified**; credential rotation is a standing **release blocker** in the
preflight and was not performed.
**Evidence:** `GP-07-IDENTITY-ROLES-AND-PERMISSIONS.md`, `GP-07-SECURITY-HARDENING.md`,
`GP-07-DATA-RETENTION-POLICY.md`, `tests/security/gp07-authorization.test.ts`,
`tests/security/gp07-ingress.test.ts`.

### The GP-01 §3 findings, as they now stand

| | Finding | State |
| --- | --- | --- |
| S1 | default admin account | preflight blocks a seed account in production |
| S2 | seed `ADMIN_*` env vars | preflight checks they are absent in production |
| S3 | rotation confirmation | **standing release blocker**, not performed |
| S4 | zod advisory | **resolved** by upgrade to 4.6.7 |
| S5 | `TRUSTED_CLIENT_IP_HEADER` | implemented; production behaviour **unverified** |
| S6 | shared rate-limit store | **implemented** in PostgreSQL |
| S7 | HSTS + `script-src` CSP | **implemented**, nonce-based, production HSTS |
| — | admin role model, disable flag, audit log | **implemented** |

---

## GP-17 — Security & Privacy · original baseline entry (superseded above)

**Exists:** HMAC-signed sessions bound to the password hash; `httpOnly` / `sameSite=lax` /
conditional `secure` cookie; `timingSafeEqual`; `SESSION_SECRET` minimum 32 chars; 5 security
headers; honeypot; rate limits on login (30/IP, 8/email per 10 min) and inquiry (5/IP);
upload allow-list; private R2 delivery behind admin auth; finalized bilingual privacy and
terms pages.
**Reusable:** all of it.
**Missing (from GP-01 §3):** S1 default admin account; S2 seed `ADMIN_*` env vars; S3
rotation confirmation; S4 zod advisory (needs zod 3→4 major); S5 `TRUSTED_CLIENT_IP_HEADER`
confirmation; S6 shared rate-limit store; S7 HSTS + `script-src` CSP; admin role model;
account disable flag; consent mechanism; audit log.
**DB changes:** `admins` — add `disabled_at`, `role`; new `audit_log`; consent on
`visitor_sessions`.
**Dependencies:** GP-11 for consent. **Priority:** P1 for S1–S3 (owner), P3 for the rest.
**Acceptance:** no default account; no plaintext admin password in any environment; rotation
confirmed; HSTS present; consent recorded before any tag fires.

## GP-18 — Blog & Content Marketing · **Missing**

**Exists:** nothing.
**Reusable:** GP-05 bilingual CRUD pattern; GP-08 media; `PolicyPage.tsx` as a long-form
layout reference.
**DB changes:** new `posts` (bilingual title/slug/excerpt/body, status, published_at,
author_id, hero media, SEO fields) and `post_tags`.
**Dependencies:** GP-03, GP-08, GP-15. **Priority:** P3 — Batch 7 or deferred past v1.0.
**Acceptance:** draft/publish workflow; slug-addressable posts in both languages; included
in sitemap; renders in both themes.

---

## Business OS mapping — suspended, not cancelled

| Business OS area | GP module | Disposition |
|---|---|---|
| Architecture specification | GP-01 | Carried forward unchanged |
| Database blueprint | GP-04 to GP-12 | GP-04's share realised (19 tables, 2 views); remainder deferred |
| Module & entity register | GP master register | Superseded for v1.0 scope only |
| Stage/batch roadmap | `GP-RELEASE-ROADMAP.md` | Suspended; GP batches take precedence |
| Acceptance criteria register | per-module criteria above | Reused where modules overlap |
| Open decisions register | GP-01 §8 | Still open; owner input required |
| Engineering governance | all | **Unchanged and still binding** |

Source documents preserved at `RB_REQUIREMENTS_BASELINE/`, `RB_DEVELOPMENT_BASELINE/`,
`RB_PHASE_04_COMPREHENSIVE_GAP_ANALYSIS_REPORT_v3.md`, `RB_FINAL_01_REPORT.md`,
`RB_FINAL_02_REPORT.md`. None deleted, moved or overwritten.
