# GP-01 — Production Recovery & Development Baseline

**Release:** Campaign Ready Release v1.0 · **Batch:** GP-01 · **Date:** 2026-12-11
**Baseline commit:** `6cca45f` · **Branch:** `main`
**Nothing staged, committed, pushed or deployed in this batch. No production database writes.**

Verification method is stated for every claim. Items that could not be verified are marked
**UNVERIFIED** with the reason, not estimated.

---

## 1. Repository state — verified

| Check | Result | Method |
|---|---|---|
| Branch | `main` | `git status -sb` |
| HEAD | `6cca45f` "Build with Webpack so Hostinger's npm run build succeeds" | `git log` |
| Remote | `https://github.com/researchandbeyond25-creator/randb.git` | `git remote -v` |
| Ahead / behind `origin/main` | `0 / 0` | `git rev-list --left-right --count` |
| Tracked-file diff vs origin | none | `git diff --stat origin/main` (empty) |
| Working tree | clean, no untracked files | `git status --short` (empty) |
| Tree hash local vs origin | `bf85c422…` identical on both | `git rev-parse HEAD^{tree}` |
| Total commits | 6 | `git rev-list --count` |

**Local working tree is byte-identical to the GitHub source at `origin/main`.**

*GP-02 correction:* this establishes parity with the **source repository**, and does not by
itself prove that the artifact deployed on Hostinger was built from that commit — no
deployment hash or build id was verified. Production behaviour observed in §2 is consistent
with this commit, but the stronger claim originally made here is withdrawn.

### Secrets in version control — clean

Only `.env.example` was ever tracked (`git log --all --diff-filter=A`). `.gitignore` covers
`.env` (line 16), `.env.*` (line 17) and `*.pem` (line 19); `ca.pem` is present on disk and
correctly untracked. No credential has entered git history.

### Architecture and dependencies

Next.js 16.4.6 (App Router, React 19.2), PostgreSQL via `pg`, Zod validation, nodemailer,
`@aws-sdk/client-s3` for Cloudflare R2. Tailwind CSS 4 via PostCSS. Node `>=20.9.0`.
Production dependency count is deliberately small — 6 runtime packages.

### Routes — 23 files, complete inventory

**Public (8):** `/`, `/privacy`, `/terms` and the `/en` mirror of each, plus two layouts.
**Admin (11):** `/admin/login`, `/admin` (dashboard), and list + detail pairs for
`services`, `testimonials`, `faqs`, `inquiries`, plus `settings`.
**API (2):** `POST /api/inquiries`, `GET /api/admin/files/[id]`.

### Database schema — 7 tables

`admins`, `services`, `testimonials`, `faqs`, `settings`, `inquiries`, `inquiry_files`.
Migration mechanism is a single idempotent `db/schema.sql` applied by `scripts/migrate.mjs`
— `CREATE TABLE IF NOT EXISTS` plus `ADD COLUMN IF NOT EXISTS` and a guarded `DO $$` block
for the v1→v2 bilingual rename. Safe to re-run; no destructive statements. Indexes exist on
`inquiries(status, created_at DESC)`, `inquiries(created_at DESC)`, `inquiry_files(inquiry_id)`.

**No table, column or index exists for:** products, portfolio, case studies, media library,
blog, visitor events, anonymous sessions, UTM/attribution, lead qualification beyond a
3-value status, or follow-up scheduling. Verified by `grep` over `db/schema.sql`.

### Authentication and authorization

Stateless HMAC-SHA256 signed session token (`src/lib/session.ts`), 7-day expiry, cookie
`rb_admin_session` set `httpOnly`, `sameSite=lax`, `secure` conditional on `COOKIE_SECURE`.
Session payload is bound to the account's password hash via `sessionVersion()`, so a password
change invalidates existing cookies. Signature compared with `timingSafeEqual`.
`SESSION_SECRET` is rejected below 32 characters. **This is sound; no change recommended.**

There is a single flat admin role — no role/permission model, no account disable flag.

### Existing CMS capability

Editable today: services, testimonials, FAQs (full CRUD, bilingual) and 43 settings fields
across 5 groups — `identity`, `contact`, `social`, `about`, `stats`. Three publish toggles
exist (`publish_contacts`, `publish_testimonials`, `publish_stats`).

Not editable: hero copy, process/"How it works" steps, section order, section visibility
beyond those three toggles, navigation, SEO metadata, or any media asset.

---

## 2. Production verification — verified live

`https://researchandbeyondbd.com`, read-only HTTP, 2026-12-11.

| Path | Status | Note |
|---|---|---|
| `/` | **200** | 4.1 s first hit (cold), 0.7 s warm |
| `/en` | **200** | |
| `/admin` | **307** → `/admin/login` | protected route behaves correctly |
| `/admin/login` | **200** | |
| `/privacy`, `/terms` | **200**, **200** | |
| `/en/privacy`, `/en/terms` | **200**, **200** | |
| `/robots.txt` | **200** | disallows `/admin`, `/api`; declares sitemap |
| `/sitemap.xml` | **200** | correct absolute URLs, `hreflang` bn/en pairs |

HTTPS serves on all paths. `SITE_URL` is correctly configured in production — robots and
sitemap emit `https://researchandbeyondbd.com`, not a placeholder.

### Previous deployment blockers — both resolved

- **Turbopack worker failure:** resolved. `package.json` builds with `next build --webpack`;
  production serves successfully.
- **Missing `DATABASE_CA_CERT` / Aiven TLS verification:** **resolved, proven by output.**
  The production `/en` page renders four database-driven service cards (*Academic Research &
  Thesis Consultancy*, *Quantitative & Statistical Data Analysis*, *Machine Learning Model
  Development*, *Behavioral & Market Research*). A page cannot render DB rows without a
  working verified-TLS connection to Aiven. **TLS verification was not weakened to achieve
  this** — `sslOptions()` still sets `rejectUnauthorized: true` and supplies the CA through
  `DATABASE_CA_CERT` / `DATABASE_CA_CERT_FILE`.

### Response headers — verified

Present: `content-security-policy` (`frame-ancestors 'self'; object-src 'none'; base-uri
'self'`), `permissions-policy`, `x-content-type-options: nosniff`, `referrer-policy:
strict-origin-when-cross-origin`, `x-frame-options: SAMEORIGIN`. `x-powered-by` is absent
(`poweredByHeader: false`).

**Absent: `Strict-Transport-Security`.** Also absent: a `default-src`/`script-src` CSP —
the current policy constrains framing and base URI only, so it provides no XSS containment.

### UNVERIFIED in production

- **Hostinger runtime logs and environment values** — no runtime access from this session.
  Whether `SMTP_HOST` is now set in production cannot be read.
- **`POST /api/inquiries` end to end** — deliberately not exercised. A real submission is a
  production database write, which this batch prohibits.
- **Cloudflare R2 connectivity in production** — requires either a live upload or production
  credentials; both out of scope. `scripts/verify-r2.mjs` exists for the owner to run.
- **Whether the leftover `admin@localhost.test` account still exists in the production
  database** — requires a production DB read with production credentials. See §3.

### Standalone deployment configuration — not configured

`next.config.mjs` does **not** set `output: 'standalone'`. The app is served via
`next start`, which requires the full `node_modules` tree on the host. This works today, so
it is **not a blocker**, but it makes deployments heavier than necessary.

---

## 3. Security readiness

Classification: **LAUNCH-BLOCKING** / **IMPORTANT** / **DEFERRED**.
No credential, connection string, key or certificate content appears in this document.

### LAUNCH-BLOCKING

**S1 — Leftover default administrator — PREVIOUSLY RESOLVED (GP-02 correction).**
A seed account (`admin@localhost.test`, id 1) was reported by RB FINAL-01 blocker #2 and
FINAL-02 alongside the real Super Admin. **FINAL-03 subsequently reported its deletion.**
This item is therefore recorded as *previously resolved, pending read-only production
reconfirmation* — not as an open blocker. Nothing was deleted or altered in GP-01 or GP-02.
*Owner action:* a read-only confirmation that the row is absent closes this item.

**S2 — Seed-only administrator environment variables remain active in production.**
`scripts/create-admin.mjs` reads `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` from the
environment. If those stay populated in the Hostinger environment, the admin password lives
in plaintext in a long-lived config store and anyone who can run `npm run admin:create` on
the host can reset the administrator. The script already offers `--prompt`, which keeps the
password out of files, shell history and process arguments.
*Minimal fix:* clear the three `ADMIN_*` values from the production environment after the
real Super Admin exists; use `--prompt` for future changes.

**S3 — Credential rotation status is unconfirmed.** The task brief records previously
exposed database, administrator, session and R2 credentials. Git history is clean (§1), so
any exposure was outside version control and cannot be assessed from the repository.
**UNVERIFIED — owner must confirm** whether DB, `SESSION_SECRET`, admin and R2 credentials
were rotated after exposure. Rotating `SESSION_SECRET` additionally invalidates all existing
admin sessions, which is the desired effect after an exposure.
*No rotation was performed — that requires explicit owner authorization.*

### IMPORTANT

**S4 — `zod` high-severity advisory.** `npm audit --omit=dev`: 1 high,
GHSA-mrhx-c7xc-m3w5 — memory exhaustion while validating oversized constrained collections.
Installed `zod ^3.25.0`; fix requires **zod 4.6.7, a breaking major**. Zod validates the
public inquiry form, so this is reachable from unauthenticated input. Mitigating factors:
`MAX_UPLOAD_MB` (25) and `MAX_FILES` bound the request body, and a 5-per-10-minutes IP rate
limit bounds attempt volume. `npm audit fix --force` was **not** run, per instruction.
*Recommended:* schedule the zod 3→4 migration as its own reviewed change in Batch 7.

**S5 — Trusted client IP is configuration-dependent and fails open to `unknown`.**
`clientIp()` reads only the header named by `TRUSTED_CLIENT_IP_HEADER` and returns
`'unknown'` if unset or not a valid IP. Correct design — it never trusts an arbitrary
`x-forwarded-for`. But if that variable is unset in production, **every visitor shares the
single rate-limit bucket `inquiry:unknown`**, so one attacker's 5 submissions lock out all
legitimate visitors for 10 minutes. **UNVERIFIED in production.**
*Owner action:* confirm `TRUSTED_CLIENT_IP_HEADER` is set to the header Hostinger's proxy
actually supplies.

**S6 — Rate limiting is per-process and in-memory.** `src/lib/rate-limit.ts` holds buckets in
a `Map`, capped at 5000 entries. Limits reset on restart and are not shared across
instances. Adequate for one Node process; it silently stops being a control under
horizontal scaling. Also note the cap causes `rateLimit` to **return false** (deny) when
full, which fails closed — safe, but a full table denies legitimate submissions.

**S7 — No `Strict-Transport-Security` header, and CSP has no `script-src`.** See §2. HSTS is
a one-line addition to `next.config.mjs`. A script CSP is a larger change because the theme
boot script is inline (`src/lib/boot-script.ts`) and would need a nonce or hash.

**S8 — No lead notification path is confirmed active.** `SMTP_HOST` empty in production means
nobody is told a lead arrived. Not data loss: verified in code that the insert commits
inside `transaction()` **before** mail is attempted, mail runs through `Promise.allSettled`,
and the handler returns `{ ok: true, ref }` regardless — so FINAL-01 blocker #1 ("inquiries
fail") **no longer applies**; FINAL-02's assessment is confirmed correct. The cost is purely
operational: `/admin/inquiries` must be checked by hand.

### DEFERRED

**S9 — `npm test` cannot execute on this machine.** Reproduced: `npm test` → 9 test files
failed, "no tests" collected, a vitest/environment harness failure rather than assertion
failures. `npm run test:vm` (vmThreads pool) → **49 tests passed, 9 files, 26.5 s.** Test
count has risen from 37 at FINAL-01 to 49. No runtime impact; it is a CI/tooling risk.

**S10 — Public upload restrictions are sound.** Extension allow-list (`ALLOWED_EXTENSIONS`),
`MAX_FILES` cap, `MAX_UPLOAD_MB` size cap, stored names decoupled from client-supplied names,
original extension kept only as R2 metadata. Private R2 access is mediated by
`GET /api/admin/files/[id]`, behind admin auth — objects are not publicly addressable.
Honeypot (`website` field) returns a fake success ref `RB-0000-0000` without writing.

**S11 — Backup and migration safety.** `docs/engineering/BASELINE_AND_RECOVERY.md` documents
a `pg_dump`/`pg_restore` procedure that explicitly forbids restoring over the live database.
`db/schema.sql` is idempotent and non-destructive. No scheduled automated backup of the
Aiven production database is evidenced in the repository — **owner should confirm** Aiven's
own backup retention is enabled.

---

## 4. UI/UX and CMS gap assessment

No UI change was made or designed in this batch, per instruction.

### Public website — what exists

23 components in `src/components/site/`. `globals.css` is 597 lines with a structured token
system: `:root` (light) / `.dark` (dark) blocks plus a Tailwind 4 `@theme inline` block for
brand colours. Both themes are genuinely implemented, not a filter. Theme choice persists
per device and survives language switch. `prefers-reduced-motion` is respected.

Sections present: Hero, Marquee, Services, Process, About, Testimonials, FAQ, InquiryForm,
Footer, plus `LangSwitch`, `ThemeToggle`, `WhatsappButton`, and visual components
(`SpotlightCard`, `Tilt`, `ShapFigure`, `CountUp`).

### Public website — gaps

| Gap | Severity |
|---|---|
| **No products, portfolio or case-study presentation at all** — no component, route, table | High |
| **No blog / content marketing surface** | High |
| Single-page funnel only; no dedicated service detail page for SEO depth | High |
| Hero copy is not editable from the admin panel | Medium |
| No section ordering or visibility control beyond 3 publish toggles | Medium |
| Trust signals limited to testimonials + 3 stat counters; no client logos, credentials, certifications | Medium |
| Conversion CTA exists but sits in one funnel position; no sticky/repeat CTA strategy | Medium |
| Accessibility and Core Web Vitals not measured — **UNVERIFIED**, no Lighthouse/axe run this batch | Medium |
| Cold first-paint 4.1 s on production `/` (warm 0.7 s) — suggests cold start, not page weight; needs confirmation | Medium |

**Retain:** the token system, both themes, bilingual architecture, `SectionHeading`,
`SpotlightCard`, motion handling. These are a sound foundation — GP-02 should extend, not
replace them.

### Admin panel — what exists

`src/components/admin/`: `Shell.tsx` (layout + sidebar), `NavLink`, `Flash`, `DeleteButton`,
`ui.tsx` (shared primitives). 5 reusable pieces total.

### Admin panel — gaps

| Gap | Severity |
|---|---|
| **No products, portfolio, case-study or media management** | High |
| **No media library** — uploads exist only as inquiry attachments | High |
| **No website section controls** (hero, process steps, order, visibility) | High |
| Dashboard information hierarchy is minimal — no funnel, conversion or campaign view | High |
| No table filtering, sorting or pagination evidenced on list routes | Medium |
| Component library too thin (5 pieces) for the 18-module surface ahead | Medium |
| Single flat admin role; no per-user permissions, no account disable flag | Medium |
| Responsive behaviour of the panel not measured — **UNVERIFIED** | Low |

---

## 5. Marketing and lead management readiness

| Capability | Status | Evidence |
|---|---|---|
| UTM capture in URLs | **Partial** | `src/lib/campaign.ts` — allow-lists the 5 `utm_*` keys, length-caps at 150, strips control characters, and forwards them across navigation |
| **UTM persistence to database** | **Missing** | `grep -ci utm db/schema.sql` → **0**. No UTM column on `inquiries` |
| First-touch attribution | **Missing** | no storage, no cookie |
| Last-touch attribution | **Missing** | same |
| Campaign identifiers | **Partial** | survive in the URL only; lost at submission |
| Inquiry submission + persistence | **Implemented** | `POST /api/inquiries`, single `transaction()`, unique `ref_code` via `makeRefCode` |
| Lead status | **Partial** | 3-value `CHECK (pending, in_review, completed)` — a workflow flag, not qualification |
| Lead qualification / scoring | **Missing** | no column, no logic |
| Follow-up scheduling | **Missing** | `admin_note` free text only; no due date, owner or reminder |
| Visitor events | **Missing** | no table |
| Anonymous session identifier | **Missing** | no cookie, no table |
| Meta Pixel / Conversions API | **Missing** | `fbq` absent from source and from production HTML |
| Google Analytics 4 | **Missing** | `gtag` absent from both |
| Google Tag Manager | **Missing** | `dataLayer` / `googletagmanager` absent from both |
| Google Ads / YouTube conversions | **Missing** | no conversion tag |
| Consent-aware tracking | **Missing** | no consent mechanism exists |
| Conversion event deduplication | **Missing** | no event id generation |
| Marketing reporting / campaign performance | **Missing** | no admin view, no data to report on |

**The decisive finding for this release.** The platform captures leads correctly but cannot
attribute a single one. A campaign can be run, and it will produce inquiries, but **no
report can say which campaign produced them** — `utm_*` values reach the page and are then
discarded at submission. Attribution is the gating capability for every revenue decision in
the Growth Platform, and it is a **small, self-contained change**: add attribution columns to
`inquiries`, read `campaignQuery` values in the form, persist them.

No tracking script was installed and no customer information was sent to any third party in
this batch, per instruction.

---

## 6. Baseline verdict

**READY WITH BLOCKERS.**

Production is live, healthy, serving both languages over HTTPS, with working verified-TLS
database connectivity and correct admin-route protection. Both previously reported
deployment blockers are resolved. The blockers that remain are an unconfirmed default
administrator account (S1), active seed admin environment variables (S2), and unconfirmed
credential rotation (S3) — all three need the **owner**, not code. S1–S3 must close before
the site is publicly announced; they do not prevent continued development.

---

## 7. Preserved prior plan

The **Research & Beyond Business OS** development roadmap is **SUSPENDED, NOT CANCELLED.**
No file was deleted, moved or overwritten. Preserved intact:

- `RB_REQUIREMENTS_BASELINE/` — 7 registers
- `RB_DEVELOPMENT_BASELINE/` — 10 documents incl. `04_STAGE_BATCH_ROADMAP.md`
- `RB_PHASE_04_COMPREHENSIVE_GAP_ANALYSIS_REPORT_v3.md`
- `RB_FINAL_01_REPORT.md`, `RB_FINAL_02_REPORT.md`
- `docs/engineering/BASELINE_AND_RECOVERY.md`

See `GP-MASTER-MODULE-REGISTER.md` for the module-level mapping between the two plans.

---

## 8. Owner decisions required before GP-02

1. Confirm whether `admin@localhost.test` still exists in the production database, and
   authorize deletion or password rotation (**S1**).
2. Confirm whether DB, `SESSION_SECRET`, admin and R2 credentials were rotated after the
   recorded exposure (**S3**).
3. Authorize clearing `ADMIN_*` variables from the production environment (**S2**).
4. Confirm the value of `TRUSTED_CLIENT_IP_HEADER` in production (**S5**).
5. Decide whether SMTP is configured now or lead notification stays manual (**S8**).
6. Confirm Aiven automated backup retention is enabled (**S11**).
