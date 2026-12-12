# GP-03 — Professional Admin Panel & Business Growth Design System

**Batch:** 3 of 8 (Professional Admin Panel Redesign)
**Status:** implemented, awaiting owner visual approval
**Scope:** `/admin` only. The public website was not changed in this batch.
**Companion documents:** [GP-ADMIN-DESIGN-SYSTEM.md](GP-ADMIN-DESIGN-SYSTEM.md),
[GP-ADMIN-COMPONENT-INVENTORY.md](GP-ADMIN-COMPONENT-INVENTORY.md)

---

## 1. Implemented admin visual transformation

The old panel was a single `Shell.tsx` with a flat list of five links, a dashboard of
four count tiles, hand-rolled `<table>` markup per screen, and forms built from loose
`<label>`/`<input>` pairs. It has been replaced by a shell, a navigation architecture,
a component kit and a set of rebuilt screens.

**Structural changes, not only styling:**

| Area | Before | After |
|---|---|---|
| Shell | One component, static header, five links | `AppShell` + `Sidebar` + `TopBar`; collapsible rail, mobile drawer with scrim, sticky top bar, breadcrumbs derived from the nav tree |
| Navigation | Flat list of 5 | 8 groups, 30 destinations, each with an honest status (`ready` / `preview` / `planned`) |
| Dashboard | 4 count tiles | Grouped command centre: incoming demand, explicitly unmeasured metrics, latest requests, service demand, website content state |
| Tables | Bespoke markup per screen | One `DataTable` primitive — search, sort, optional columns, paging, row-action menus, card layout below `md` |
| Forms | Loose inputs | `FormSection` / `FormGrid` / `Field` / `BilingualField` / `FormActions`, with one sticky action bar per form |
| Destructive actions | `window.confirm` | `ConfirmDialog` with focus trap and type-to-confirm on services and requests |
| Feedback | A single flash string | Toasts, inline messages, empty / loading / error states, and an explicit "Not tracked" state |
| Theme | Light only on login, ad-hoc dark elsewhere | One admin token layer, both themes, AA-measured |

**Density.** The admin now runs at 0.89–0.92rem body text, 2.25rem controls and
0.75rem card radii against the public site's 1rem / 3rem / 1–1.5rem. The admin borrows
the brand's colour tokens and typefaces and nothing else — no aurora, no gradient
bands, no pill buttons, no hero type. The reasoning is in the design system, §1.

**Two genuine contrast defects were found and fixed** while measuring, rather than
being styled around:

| Token | Problem | Fix |
|---|---|---|
| `--rb-subtle` | `#6b76a0` measures 4.11:1 on the admin canvas — below AA | `#5f6991` inside `.admin-root` |
| `--rb-danger-text` | `#c4183c` measures 2.96:1 on the dark card | `#ff8098` inside `.dark .admin-root` |

---

## 2. Navigation and dashboard improvements

### Navigation

Eight groups, exactly as specified: Workspace, Website Management, Business Management,
Brand and Expertise, Content Management, Customer Management, Marketing and Growth,
Administration.

The rule that makes "only implemented modules may have active navigation destinations"
structural rather than editorial is a three-value status on every item in
[`src/components/admin/nav.ts`](../../src/components/admin/nav.ts):

- `ready` — the module exists; renders as a link.
- `preview` — a development-only demonstration; 404s in production and the item is
  filtered out of a production build.
- `planned` — specified but not built. Renders as **plain text with the delivering
  batch** (GP-04, GP-08, GP-10, GP-12…), never as a link.

Of the 30 entries in the eight groups, **7 are live** (pointing at 6 distinct routes —
Footer and Business Settings both open `/admin/settings`), **1 is a development
preview** (Page Builder → Section Manager) and **22 are marked planned**. Two further
development-only entries sit in their own clearly-labelled section below the groups.
Breadcrumbs are derived from the same tree, so a breadcrumb cannot name a page the
navigation does not have.

Group open/closed state and the collapsed rail persist per browser. The persistence
layer (`preferences.ts`) stores interface state only — never content and nothing about
a customer — and reads it through `useSyncExternalStore`, which is what keeps it free
of hydration mismatch under React 19's purity rules.

**Deliberately absent:** no notification bell, no global search, no account settings
link. None has a feature behind it, and the brief forbids non-functional notification,
search or account actions.

### Dashboard

Every figure is a `SELECT` against this site's own database, executed in four parallel
queries at render:

- **Incoming demand** — requests in the last 30 days against the 30 before that (a real
  comparison from `inquiries.created_at`), awaiting a reply with the oldest wait in
  days, in review, completed.
- **Not measured by this system** — four cards reading "Not tracked" with the reason:
  website visitors (no analytics or tracking scripts), conversion rate (needs a visitor
  count), revenue (no invoicing or payment data), campaign performance (UTM parameters
  are forwarded with an inquiry but no spend or impression data exists). Per the brief,
  these are shown as unavailable, not as zero.
- **Latest requests** — six most recent, each linking to its detail screen.
- **Most requested services** — last 90 days, counted and bar-scaled from real rows.
- **Website content** — active-of-total for services, testimonials and FAQs, each a
  link to its manager.

The day count on the oldest pending request is computed in SQL (`EXTRACT(DAY FROM
now() - MIN(created_at) …)`) rather than in the component, because reading the wall
clock during a server render is impure.

No revenue, no visitor count, no conversion rate and no trend line is invented
anywhere on the page.

---

## 3. Shared component inventory

41 components plus 4 supporting modules, across nine groups. Full table with files,
client/server split and intent in
[GP-ADMIN-COMPONENT-INVENTORY.md](GP-ADMIN-COMPONENT-INVENTORY.md).

| Group | Count | Members |
|---|---|---|
| Shell | 3 (+3 modules) | `AppShell`, `Sidebar`, `TopBar` · `nav.ts`, `preferences.ts`, `icons.tsx` |
| Surfaces | 5 | `PageHeader`, `Panel`, `PanelHeader`, `SplitLayout`, `LinkButton` |
| Status | 4 | `Pill`, `StatusPill`, `VisibilityPill`, `PublishPill` |
| Data display | 6 | `DataTable`, `RowActions`, `MetricCard`, `ServicesTable`, `TestimonialsTable`, `FaqsTable` |
| List controls | 4 | `SearchField`, `FilterBar`, `Pagination`, `Tabs` |
| Forms | 8 (+`fieldProps()`) | `FormSection`, `FormGrid`, `Field`, `BilingualField`, `Toggle`, `LangNote`, `FormActions`, `DeleteButton` |
| Feedback | 7 | `EmptyState`, `LoadingState`, `ErrorState`, `Unavailable`, `InlineMessage`, `ToastProvider`/`useToast`, `Flash` |
| Overlays | 2 | `Dialog`, `ConfirmDialog` |
| Pickers | 2 (+`destinations.ts`) | `DestinationPicker`, `MediaPicker` |

**Advanced data table.** `DataTable` carries per-column `sortValue`, `searchValue`,
`optional`, `hiddenByDefault`, `customer` and `primary` flags. Optional-column
visibility is remembered per table. Below `md` every table becomes a list of cards with
the primary column as the title — no admin screen needs a horizontal scrollbar on a
phone.

**No bulk selection and no bulk delete.** The brief rules out unsafe bulk deletion, and
no screen currently has a bulk operation that would be safe to offer.

**No icon dependency was added** — 24 inline SVGs in `icons.tsx`. No new runtime
dependency of any kind was installed for this batch.

---

## 4. Existing admin screens migrated

Every existing screen was rebuilt on the kit. None lost a capability.

| Screen | Route | What changed | What was preserved |
|---|---|---|---|
| Login | `/admin/login` | Rebuilt on the admin surface; the light-theme pin was removed so it follows the theme | Credential flow, rate limiting, redirect handling |
| Dashboard | `/admin` | Fully recomposed (§2) | — |
| Project requests, list | `/admin/inquiries` | Filter chips with per-status counts, card layout below `md`, customer cells marked | SQL filter / search / paging through URL parameters, so a filtered view stays linkable |
| Project requests, detail | `/admin/inquiries/[id]` | Grouped panels with a sticky status-and-notes column; delete requires typing `delete` | Status and note server actions, attachment download path |
| Services | `/admin/services`, `/admin/services/[id]` | `DataTable` + form system | Server actions, validation, bilingual fields, ordering, active flag |
| Testimonials | `/admin/testimonials`, `/admin/testimonials/[id]` | `DataTable` + form system | As above |
| FAQs | `/admin/faqs`, `/admin/faqs/[id]` | `DataTable` + form system | As above |
| Settings | `/admin/settings` | Form sections, password change separated out | Server action, validation, the existing session-invalidation behaviour on password change |

Forms stay uncontrolled and post to the existing server actions. **The redesign changed
the markup around the inputs — not the submission contract, the validation, the
security model or UTM handling.**

Three files were deleted as superseded: `Shell.tsx`, `NavLink.tsx`, `ui.tsx`. Every
capability they provided has a replacement in the kit.

---

## 5. Section Manager and destination picker readiness

### Destination picker — built first, as instructed

`DestinationPicker` is the only way a CTA gets a link anywhere in the admin. There is
no free-text URL field. The model, validation and href resolution live in
[`src/lib/content/destinations.ts`](../../src/lib/content/destinations.ts).

Kinds offered: no link, consultation form, homepage section, website page, service,
WhatsApp, external website.

Three rules are enforced in code, not by convention:

1. **A destination that does not exist cannot be chosen.** Product, project, case-study
   and insight detail routes are specified in GP-02B but not built, so `DETAIL_ROUTES`
   marks them unavailable and the picker explains why rather than listing them. One
   flag per entity flips when GP-04 builds the route.
2. **External links must be `https:`, `mailto:` or `tel:`.** `javascript:`, `data:`,
   `vbscript:`, `file:`, protocol-relative `//host` and malformed strings are rejected
   at entry; `http:` is rejected with a pointer to the https form.
3. **An invalid destination resolves to `null`**, and a CTA with a null href renders as
   plain text — so a bad destination can never become a dead link on the public site.

Internal paths resolve per language: Bangla at the root, English under `/en`.
**24 unit tests** in `tests/unit/gp03-destinations.test.ts` cover these rules directly.

### Homepage Section Manager — development preview, read-only

`/admin/dev/section-manager` reads the live section registry (`SECTION_ORDER`,
`DEFAULT_SECTIONS`, `isSectionRenderable`, `STRUCTURAL_SECTIONS`) and shows which of the
19 homepage sections are on the live site right now, with the reason each hidden one is
hidden — "waiting on records", "structural", "always on".

**It saves nothing, and says so on the page.** Persisting section order and visibility
needs a section configuration table, which is a schema change and out of scope for this
batch. A toggle that appeared to save but did not would be exactly the "temporary state
presented as saved production configuration" the brief forbids, so the drag handle is
rendered disabled and the page states the limitation in full.

**Containment.** Both dev previews are behind a single `notFound()` at
`src/app/admin/(panel)/dev/layout.tsx`, their nav entries are filtered out of a
production build, and every page carries a standing "Development preview" banner. This
is verified signed-in, in both directions, by `tests/e2e/gp03-dev-containment.spec.ts`:
200 in development, a real 404 in a production build.

---

## 6. Before/after screenshot paths

| Set | Path | Contents |
|---|---|---|
| Before | `docs/growth-platform/evidence/gp03-admin-before/` | 64 — 8 screens × 4 viewports × 2 themes |
| After | `docs/growth-platform/evidence/gp03-admin-after/` | 104 — 13 screens × 4 viewports × 2 themes |

Screens captured after: login, dashboard, project requests list, project request
detail, services list, service editor, testimonials list, testimonial editor, FAQ list,
FAQ editor, settings, component library, section manager.
Viewports: 360, 768, 1280, 1920. Themes: light and dark.

Captured by `tests/e2e/gp03-admin-evidence.spec.ts`, which also asserts there is **no
horizontal overflow at any viewport** before writing a shot.

**Customer data is masked in three independent layers** (`tests/e2e/helpers/mask.ts`):
explicit `data-customer` markers on the new components, column and definition-list
inference for the pre-GP-03 markup used in the BEFORE set, and pattern replacement over
whatever text remains. A leak assertion then scans the rendered page for any surviving
email address or phone number, and the screenshot is not written if one is found.
Reference codes, service titles, budget ranges, statuses and timestamps are left
visible on purpose — they are business data, not customer identity, and they are what
the layout evidence needs to show.

One real overflow defect was found through these captures and fixed: the search button
pushed the project-request list to 391px at a 360px viewport.

---

## 7. Regression and build results

| Check | Command | Result |
|---|---|---|
| Unit suite | `npm run test:vm` | **73 passed, 0 failed** (includes 24 new destination tests) |
| Application + test TypeScript | `npm run typecheck` | **Clean** |
| ESLint | `npm run lint` | **Clean** |
| Hostinger-compatible production build | `npm run build` (Webpack) | **Succeeds.** No `/admin/dev/*` route appears in the build's route table |
| Full Playwright suite, both browser projects | `npx playwright test --grep-invert "warm lab vitals"` | **85 passed, 0 failed, 51 skipped** (8.7 min) |
| Lab vitals, against the production build | `gp02-perf.spec.ts` alone, `--workers=1` | **Passes** — median warm LCP **456 ms** on `/`, **484 ms** on `/en` |

The 51 skips are the capture specs declining to run a second time under the mobile
project — see the note below. Within the full run:

| Suite | Result |
|---|---|
| `gp03-admin-evidence.spec.ts` | 10 / 10 — 104 screenshots, overflow-checked, no customer-data leak |
| `gp03-admin-a11y.spec.ts` | 8 / 8, in both projects |
| `gp03-admin-crud.spec.ts` | 6 / 6 round trips |
| `gp03-dev-containment.spec.ts` | Passes in both directions: 200 in development, 404 in the production build |
| `gp02-contrast.spec.ts` | Passes in both projects |
| `gp02-evidence`, `gp02a-sections`, `gp02b-sections`, `gp02b-showcase` | Pass |
| `public-smoke.spec.ts` | Passes |

**Accessibility, measured.** 261 text nodes × 11 screens × 2 themes checked for WCAG
2.1 AA text contrast — 0 failures. Also checked: visible focus on every tab stop,
accessible names on icon-only controls, one `<main>` and one `<h1>` per screen, every
`<nav>` labelled, dialog focus trap / Escape / focus restore / scroll lock,
type-to-confirm gating, and reduced-motion support.
**This is not a full WCAG 2.1 AA conformance claim.** Colour-blind simulation, screen
reader testing with real assistive technology and non-text contrast are not covered.

### Three defects the full-suite run exposed, and their fixes

The first attempt at a complete run failed 15 tests. None of them was a defect in the
redesigned admin, but two were real defects in the test suite and one was a stale
selector left behind by GP-02B. All three are fixed; nothing was skipped to make the
run green.

1. **A stale selector in `gp02a-sections.spec.ts`.** It located the hero at
   `main > section:first-of-type`. GP-02B wraps every homepage section in a
   `display:contents` div carrying its registry key, so the hero stopped being a direct
   child of `<main>` and the spec had been failing since that change — in both browser
   projects, serially as well as in parallel. Retargeted to the hero's own `#top` id.

2. **Two browser projects writing to one database.** `gp03-admin-crud.spec.ts` ran in
   `chromium-desktop` and `chromium-mobile` at the same time, against the same records,
   so the FAQ round trip read back the other worker's edit. The spec is now
   single-project and serial, and its test marker carries a per-run id, so a run that
   dies midway can no longer poison the next one through a `.first()` match. Six orphan
   FAQ rows left by the crashed runs were deleted from the local development database.

3. **Capture specs re-running under mobile emulation.** Five specs set their own
   viewport sizes, so the mobile project re-shot identical layouts at a 3× device scale
   factor: no extra coverage, two workers racing on one output directory, and full-page
   shots at 1280 and 1920 that ran past the 30s timeout. They now carry a describe-scope
   project guard (`tests/e2e/helpers/project.ts`). It has to be a scope modifier rather
   than a `test.skip()` inside the test body — a body-level skip runs only after
   Playwright has built the `page` fixture, and it was that fixture setup timing out.
   The admin capture sweep also got a realistic budget: thirteen screens navigated,
   masked, overflow-checked and captured is not a 30-second test.

   Run time fell from 36.4 min to 8.7 min, and the timeouts went with it.

**Why the perf spec is measured separately.** `gp02-perf.spec.ts` asserts a warm LCP
under 2.5 s. Inside the mixed suite, against `next dev`, with four other workers on the
machine, it measured ~3.0 s — a measurement of the load on the box, not of the page.
Run the way its own header specifies — alone, one worker, against a local production
build — the same pages measure **456 ms** and **484 ms**. The spec now carries that
constraint in code.

**Test data safety.** The CRUD suite creates and deletes its own synthetic inquiry
(marker `ZZ GP-03 TEST RECORD`) and refuses to run against a non-local `DATABASE_URL`.
No production database write was performed. After the final run the local database was
verified back to its real contents: 6 FAQs, 4 services, 4 testimonials, 2 inquiries,
both inquiries with an empty `admin_note`, and zero rows carrying a test marker in any
of the four tables.

**Not done, by instruction:** no git staging, commit, push or deployment; no schema
change; no credential rotation; no dependency added or upgraded; no tracking script; no
TLS setting touched.

---

## 8. Local preview URLs

| Build | URL | Notes |
|---|---|---|
| Development (`npm run dev`) | `http://localhost:3000/admin` | Includes `/admin/dev/components` and `/admin/dev/section-manager` |
| Production build (`npm run build` + `npm run start -- -p 3200`) | `http://localhost:3200/admin` | Both `/admin/dev/*` routes return 404 here, as do the GP-02B showcase fixtures |

Sign in with the existing local administrator account. Both servers read the local
PostgreSQL database; neither touches production.

---

## 9. Remaining limitations

1. **Section order and visibility cannot be saved.** No section configuration table
   exists; adding one is a schema change. The Section Manager is read-only and says so.
2. **No media library.** `MediaPicker` is the interface a library will plug into — it
   validates a path or https address, previews it and warns on missing alternative
   text, but there is no upload control. The only upload path in the codebase is the
   private inquiry attachment, and the brief rules out enabling public file uploads.
3. **Twenty-two navigation destinations are marked planned**, including every Marketing
   and Growth entry. They are visible so the shape of the platform is legible, but they
   are not links.
4. **Four dashboard metrics read "Not tracked"** — visitors, conversion rate, revenue
   and campaign performance. Nothing in this system records them. They become real only
   when analytics (GP-14) and attribution (GP-12) land.
5. **No bulk operations** on any list.
6. **Accessibility coverage is partial** — see §7. No axe run, no assistive-technology
   testing.
7. **Product, project, case-study and insight detail routes do not exist**, so the
   destination picker cannot offer them yet.
8. **Screenshot capture and lab-vitals measurement are single-project by design.**
   The captures run only in `chromium-desktop`, and the perf spec must be run alone
   against a production build. Both constraints are now enforced in the specs, but they
   mean a bare `npx playwright test` leaves the perf gate unmeasured — it has to be run
   as its own step. The behavioural suites (accessibility, containment, contrast,
   smoke, route protection) still run in both browser projects.

---

## 10. Recommended GP-04 implementation sequence

GP-04 is Business Showcase, Media & Website CMS. In dependency order:

1. **Section configuration table and migration** — `homepage_sections` (key, position,
   enabled). This unblocks a working Section Manager, which is the single most visible
   gap left by GP-03. Flip the manager from read-only to persisting in the same step.
2. **Media library and upload path** — storage, an admin-only upload endpoint with type
   and size validation, and a record table. Wire it to `MediaPicker.onBrowse`, which is
   already the seam. Keep public upload closed.
3. **Business entity tables and CRUD** — products, projects, case studies, industries,
   technologies, team, insights. Each follows the existing services/testimonials/FAQ
   pattern: `DataTable` list, `FormSection` editor, bilingual fields, active flag.
   The admin kit needs no new primitive for these.
4. **Detail routes for the four showcase entities** — then flip the matching
   `DETAIL_ROUTES` flag so the destination picker offers them. The picker needs no other
   change.
5. **Hero, Navigation, CTA Manager and Footer editors** — these are the remaining
   Website Management entries; each is a settings-shaped form plus `DestinationPicker`.
6. **Re-run the GP-03 evidence and a11y suites** once new screens exist, so the
   contrast and overflow guarantees extend to them.

Items 1 and 2 require a schema change and therefore explicit owner authorization before
GP-04 begins.

---

*Prepared for owner visual approval. GP-04 has not been started.*
