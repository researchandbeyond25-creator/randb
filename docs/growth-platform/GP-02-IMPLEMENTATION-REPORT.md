# GP-02 — Premium Public Website UI/UX Upgrade

**Release:** Campaign Ready Release v1.0 · **Batch:** GP-02 · **Date:** 2026-12-11
**Baseline commit:** `6cca45f` · **Branch:** `main`
**Nothing staged, committed, pushed or deployed. No database schema change. No production write.**

Every number below was measured in this batch. Anything not measured is marked
**UNVERIFIED** rather than estimated.

---

## 1. Implemented visual improvements

The diagnosis from the before-capture was specific: **Day Mode had no surface hierarchy.**
`--rb-bg` and `--rb-surface` were both `#ffffff`, so a card and the page behind it were
the same colour, and the only separation was a 1px line plus a single wide, low-opacity
shadow that read as grey haze. Sections alternated `#ffffff` / `#f2f5fc`, a 2% step that
is invisible on most screens. There was no decorative treatment of any kind in Day Mode.
The result was a white sheet with faint rectangles on it.

What changed:

| # | Change | Effect |
|---|---|---|
| 1 | **Canvas is no longer white.** `--rb-bg` `#ffffff` → `#f6f8fd`, `--rb-bg-alt` → `#eaf0fa`, while `--rb-surface` stays `#ffffff` | A card is now a white object on a cool neutral ground, so it reads as raised without needing a heavy shadow |
| 2 | **Four-level surface hierarchy** — canvas < paper band < surface < raised | Sections and the objects on them occupy distinct planes |
| 3 | **Layered shadows** replace the single wide blur: `--rb-shadow-xs/soft/(base)/lift`, each with two stops, navy-tinted | Real elevation instead of grey smudge; this is the single biggest contributor to the "premium" read |
| 4 | **Scientific/data decoration added to Day Mode**: `.pattern-grid` (blueprint grid), `.pattern-dots` (dot matrix), `.pattern-wash` (two soft contour pools) | Day Mode has visual texture for the first time; all three are pure CSS gradients — no image request, no dependency, and they re-tint per theme from `--rb-pattern-*` |
| 5 | **Section rhythm tokenised** — `--rb-section-y` via `clamp()`, applied through a `section-y` utility, replacing per-component `py-20 lg:py-28` | Consistent vertical rhythm that scales with viewport instead of jumping at one breakpoint |
| 6 | **Fluid typography scale** — eight `clamp()` steps, exposed as `text-step-*` | Headings shrink smoothly to 360px instead of relying on three hardcoded sizes |
| 7 | **`shell` container utility** from `--rb-container` | Replaces repeated `mx-auto max-w-6xl px-4 sm:px-6` |
| 8 | **Header CTA now appears from 640px, not 768px** | See §9 — this was a real conversion gap, not a cosmetic change |
| 9 | **About section no longer leaves a dead half-page** when stats are unpublished — it narrows to a single readable column | The before-capture shows roughly half the section empty |
| 10 | **About "what to discuss" is now a card**, not loose list items on bare canvas | The section had no internal structure in Day Mode |
| 11 | **`btn-secondary`** added — a filled low-contrast secondary action | `btn-outline` on a Day Mode card read as a disabled control |
| 12 | **Form fields meet a 44px touch target** (`min-h-11`) and use `--rb-line-strong` borders | Inputs were ~42px and their borders nearly vanished on white |
| 13 | **Focus ring tokenised** — `--rb-focus`, `--rb-focus-width`, plus `border-radius` so the ring follows rounded controls | One definition instead of a hardcoded colour |

### Night Mode

Treated as refinement, not redesign, per the brief. The recognisable dark identity is
unchanged: same navy band gradients, same aurora treatment, same cyan/violet accents. What
changed is depth and hierarchy only — `--rb-surface-raised`, `--rb-line-strong`, the same
four-stop shadow scale re-tinted for dark, and `--rb-pattern-*` so the new patterns work
in both themes. No glow was added and no animation was added.

---

## 2. Day and Night Mode design decisions

**The decision that mattered: the Day Mode canvas is tinted, the card is white.** The
alternative — keeping a white canvas and pushing cards grey — was rejected because grey
cards on white is what makes a page look like an unstyled template, and because it would
have forced heavier shadows to compensate, which is exactly the "washed-out" look the
brief rules out. Tinting the ground instead lets a pure-white card carry its own weight.

**Shadows are two-stop, not one.** A single `0 22px 48px -26px` blur has no contact edge,
so the object appears to float without touching anything. Adding a tight `0 2px 4px`
contact shadow under the wide ambient one is what produces physical elevation. Applied at
four levels so elevation is a scale, not a binary.

**Patterns are masked, never full-bleed.** Each uses a radial `mask-image` so it fades out
well before the section edge. An unmasked grid reads as a texture swatch; a masked one
reads as depth behind content.

**Both themes share one token set.** Every new token is defined in both `:root` and
`.dark`, so a component never branches on theme. This is also what keeps GP-03 free: the
admin panel can consume `--rb-surface`, `--rb-line-strong` and the shadow scale without
inheriting any of the public site's decorative styling, because the decoration lives in
separate `.pattern-*` classes that the admin panel simply will not apply.

**Dark bands are unchanged in both themes.** Hero, Process and the Inquiry section stay
navy in Day Mode as before. This is deliberate: it is the brand's strongest asset and the
before/after captures confirm it needed no rescue.

---

## 3. Updated component and token inventory

### Tokens added (all defined in both themes)

**Surface:** `--rb-surface-raised`, `--rb-tint`
**Text:** `--rb-subtle`
**Border:** `--rb-line-strong`
**Accent:** `--rb-accent-soft`
**Shadow:** `--rb-shadow-xs`, `--rb-shadow-soft`*, `--rb-shadow`*, `--rb-shadow-lift`
(*redefined as two-stop)
**Typography:** `--rb-step-xs` … `--rb-step-3xl` (8 steps)
**Layout:** `--rb-section-y`, `--rb-section-y-tight`, `--rb-container`, `--rb-radius-card`,
`--rb-radius-lg`
**Focus:** `--rb-focus`, `--rb-focus-width`
**Decoration:** `--rb-pattern-ink`, `--rb-pattern-dot`

Exposed to Tailwind via `@theme inline`: `raised`, `subtle`, `line-strong`, `signal-soft`,
`text-step-*`.

### Utilities added

`shell`, `section-y`, `section-y-tight`, `band-canvas`, `band-paper`, `card`,
`band-edge-top`, `band-edge-bottom`, `btn-secondary`, `.pattern-grid`, `.pattern-dots`,
`.pattern-wash`, `.has-pattern`.

### Components touched — 7 of 23

| Component | Change |
|---|---|
| `Hero.tsx` | Assurance cards → `card` + elevation; heading/lead to the fluid scale |
| `Header.tsx` | CTA breakpoint `md:` → `sm:` |
| `Services.tsx` | `band-paper` + grid pattern; cards → `card`; divider above the per-service CTA; CTA given a 44px target; fluid scale |
| `About.tsx` | `band-canvas` + wash + dots; collapses to one column with no stats; quality list → card |
| `Faq.tsx` | `band-canvas` + wash + top edge; accordion → `card` with resting `xs` shadow |
| `Testimonials.tsx` | `band-paper` + dots + top edge |
| `Marquee.tsx` | Explicit `band-canvas` |

**Unchanged (16):** `InquiryForm`, `Footer`, `PolicyPage`, `ShapFigure`, `CountUp`,
`MotionProvider`, `LandingView`, `LandingPage`, `LangSwitch`, `ThemeToggle`,
`SectionHeading`, `SpotlightCard`, `Tilt`, `Logo`, `WhatsappButton`, `icons`.
`InquiryForm` markup was deliberately not touched — its field presentation improved
through the `field-*` utilities alone, so no submission, validation, rate-limit,
reference-code or UTM code path was edited.

---

## 4. Before / after screenshot paths

32 before and 32 after PNGs — 2 languages × 2 themes × 4 widths, each captured twice
(full page, and viewport-only for an honest view of the fixed header).

```
docs/growth-platform/evidence/before/<lang>-<theme>-<width>.png
docs/growth-platform/evidence/before/<lang>-<theme>-<width>-hero.png
docs/growth-platform/evidence/after/<lang>-<theme>-<width>.png
docs/growth-platform/evidence/after/<lang>-<theme>-<width>-hero.png
```

`lang` ∈ {`bn`,`en`} · `theme` ∈ {`light`,`dark`} · `width` ∈ {360,768,1280,1920}.

Clearest Day Mode comparison: `before/en-light-1280.png` vs `after/en-light-1280.png`.

**Capture conditions differ between the two sets and this matters.** *Before* was captured
against `next dev` with the pre-GP-02 tree restored via `git stash`, so it is a true
baseline of the same code that is live. *After* was captured against the local **production
build** (`next build --webpack` + `next start`). Both used a hydrated page and the same
local database. The after set additionally hides the `next dev` indicator badge, which is
absent from a production build anyway.

---

## 5. Responsive verification results

Automated, in `tests/e2e/gp02-evidence.spec.ts`, asserted at every one of the 16
language × theme × width combinations:

| Check | Result |
|---|---|
| No unintended horizontal overflow (`scrollWidth <= clientWidth + 1`) | **PASS** at 360, 768, 1280, 1920 — all 16 |
| Correct document language attribute present | **PASS** all 16 |
| Primary CTA keyboard-focusable with a non-zero outline | **PASS** |

**17 of 17 passed.** The before set also passed the overflow assertion, so this is a
preserved property, not a fix.

Reviewed by eye from the captures: at **360px** the header carries logo, language switch,
theme toggle and menu button with no crowding, and both hero CTAs are full-width. At
**768px** the restored header CTA appears without colliding with the menu button — verified
in `after/bn-dark-768-hero.png`, which is also the widest Bangla label
("রিকোয়ারমেন্ট পাঠান"), i.e. the worst case for that bar.

**UNVERIFIED:** no real device was used; all widths are headless Chromium viewports. Touch
behaviour, iOS Safari, and Android Chrome rendering are untested.

---

## 6. Accessibility and performance measurements

### Contrast — measured, not inspected

`tests/e2e/gp02-contrast.spec.ts` reads the rendered colour of every text node via
`getComputedStyle` on the live page and computes WCAG ratios. It does **not** read the
token file.

| Pass | Light | Dark |
|---|---|---|
| bn | 79 nodes, **0 below AA** | 79 nodes, **0 below AA** |
| en | 78 nodes, **0 below AA** | 78 nodes, **0 below AA** |

Header, measured separately in both of its real states:

| State | Light | Dark |
|---|---|---|
| Transparent bar over the hero band | **15.72:1** | **15.72:1** |
| Solid bar when scrolled | **15.08:1** | **19.45:1** |

**The pre-GP-02 baseline also measured 0 below AA.** So the honest claim is that GP-02
**did not regress contrast**, not that it fixed it. The one number that moved is the
scrolled light header, 16.03:1 → 15.08:1, because `--rb-header` now matches the tinted
canvas; still far above the 4.5:1 requirement.

Three methodology notes, because each one initially produced a false result:

1. **Gradient backdrops.** `.dark-band` and `.btn-primary` paint gradients, which have no
   `backgroundColor`. Walking ancestors for an opaque colour skips past them and scores
   white hero text against the page canvas — 12 false failures. The spec now parses each
   gradient's colour stops and scores against the **worst** stop, a conservative bound.
2. **Opaque gradients must terminate the walk.** Without that, navy-on-amber button text
   also collected the surrounding navy band's stop and scored a false 1:1.
3. **Fixed overlays cannot be resolved by a DOM walk** at all. The header is excluded from
   the sweep (5 nodes per pass) and asserted explicitly in both states instead.

### Stated limitation

**No axe run, and no full accessibility pass is claimed.** GP-02 is not authorised to add
packages, and `@axe-core/playwright` is not installed. What is measured is text contrast
only. Not covered: ARIA correctness, name/role/value, heading order, landmark structure,
form-label association beyond what already exists, and screen-reader behaviour. An axe
sweep should be added when a dependency decision is permitted.

### Performance — laboratory only

`tests/e2e/gp02-perf.spec.ts`, against the **local production build** on `127.0.0.1:3200`
with the local database, median of 3 warm runs after a warm-up load:

| Route | LCP | FCP | TTFB | load |
|---|---|---|---|---|
| `/` (bn) | **364 ms** | 364 ms | 57 ms | 189 ms |
| `/en` | **368 ms** | 368 ms | 56 ms | 170 ms |

Target of warm LCP < 2.5 s is met with large margin under these conditions.

**These are lab numbers, not Core Web Vitals.** One headless Chromium, one machine, no
network throttling, a local database on the same host. No field RUM exists for this
project, so nothing is claimed about real visitors. No before/after performance improvement
is claimed either — the baseline was not measured this way, and the GP-02 changes are CSS
tokens and gradients, which would not be expected to move LCP materially.

### Cold/warm production difference — investigated, not assumed

The GP-01 report noted 4.1 s cold vs 0.7 s warm on production and this batch was asked to
investigate without assuming it is LCP or a cold start. Five sequential `curl` runs against
`https://researchandbeyondbd.com/en`, timing broken down by phase:

| Run | DNS | Connect | TLS | **TTFB** | Total | Bytes |
|---|---|---|---|---|---|---|
| 1 | 0.184 | 0.240 | 0.391 | **3.016** | 3.195 | 144,879 |
| 2 | 0.008 | 0.064 | 0.183 | **0.812** | 0.992 | 144,879 |
| 3 | 0.011 | 0.068 | 0.189 | **0.417** | 0.604 | 144,879 |
| 4 | 0.009 | 0.065 | 0.183 | **0.526** | 0.705 | 144,879 |
| 5 | 0.011 | 0.066 | 0.183 | **0.776** | 0.970 | 144,879 |

Findings, stated precisely:

- **The difference is entirely server think-time (TTFB), not delivery.** Transfer size is
  byte-identical across all five runs, and DNS/connect/TLS are stable after the first run.
- **It is therefore not an LCP problem and not a page-weight problem.** Reducing CSS or
  images would not address it.
- **It is not confirmed to be a hosting cold start.** Two hypotheses remain consistent with
  this data: a Hostinger Node process spinning up from idle, or the first Aiven PostgreSQL
  connection paying TLS handshake and authentication before the first query. Both produce a
  one-off multi-second TTFB followed by fast warm requests.
- **Discriminating test** (needs Hostinger runtime access, which this batch does not have):
  compare process uptime against the slow request's timestamp. If the process was already
  up, the cost is the database connection, not a cold start.
- Warm production TTFB (0.42–0.81 s) is ~8–14× the local warm TTFB (57 ms). The local
  database is on the same machine; the production database is Aiven over the network. Part
  of that gap is irreducible network latency to the database region.

**UNVERIFIED:** which of the two hypotheses is correct.

---

## 7. Regression test and production build results

| Gate | Command | Result |
|---|---|---|
| App typecheck | `npm run typecheck` | **PASS**, no output |
| Test typecheck | `npm run typecheck:test` | **PASS**, no output |
| Lint | `npm run lint` | **PASS**, 0 errors 0 warnings |
| Unit/integration/security | `npm run test:vm` | **PASS — 49/49, 9 files, 5.4 s** |
| Public smoke e2e | `E2E_SAFE=true npx playwright test public-smoke` | **PASS — 2/2** (desktop + mobile) |
| Production build | `npm run build` | **PASS — "Compiled successfully in 7.6s"** |

The build banner reads `▲ Next.js 16.4.6 (webpack)` and the script is still
`next build --webpack`. **The Hostinger-compatible build configuration is unchanged** — no
Turbopack reintroduced, `next.config.mjs` untouched.

`npm test` (the default runner) still fails as a harness error, unchanged from GP-01 §S9.
`npm run test:vm` remains the working runner. GP-02 did not alter this either way.

All local inquiry testing was mocked/isolated. **No inquiry was submitted to production.**

---

## 8. Roadmap corrections

Applied as instructed; `GP-RELEASE-ROADMAP.md` and `GP-01-BASELINE-REPORT.md` should be
read together with these:

1. **S1 — default administrator: reclassified.** FINAL-03 reported the deletion. Now
   recorded as **previously resolved, pending read-only production reconfirmation**, not as
   an open blocker. Nothing was deleted in this batch.
2. **Repo/production parity claim narrowed.** GP-01 §1 showed local and `origin/main` trees
   are byte-identical. That is parity with the **GitHub source**, and does not by itself
   prove the deployed Hostinger artifact matches it — no deployment hash was verified.
   GP-01's claim is corrected to that narrower statement.
3. **Trusted ingress IP (S5) and effective inquiry rate limiting (S6) moved into the
   pre-campaign release gate.** Under paid traffic an unset `TRUSTED_CLIENT_IP_HEADER`
   collapses every visitor into one bucket, so this stops being a hardening item and
   becomes a campaign-blocking one.
4. **SMTP notification verification is now required before paid campaign launch.** Paying
   for leads nobody is notified about is not an acceptable operating state, even though
   inquiries are safely stored.
5. **The Zod advisory (S4) must be resolved, or a verified effective mitigation
   demonstrated, before campaign launch** — not deferred to Batch 7 as originally scheduled.
   It is reachable from the unauthenticated public form.
6. **Consent infrastructure (GP-17) must precede GP-13 tracking integration.** Batch 6
   cannot begin its tracking work until consent exists.
7. **Products and portfolio remain Batch 4 implementation.** GP-02 added no product,
   portfolio or case-study code — only the documented extension points in §9.
8. **Business OS roadmap remains SUSPENDED, NOT CANCELLED.** No baseline document was
   deleted, moved or modified in this batch.

---

## 9. Future showcase readiness

Documentation only. **No fake product, no placeholder project, no empty public section, no
new table, no hardcoded showcase content was created.**

The section contract is already established by `LandingView.tsx`, which composes the page
as an explicit ordered list inside `<main>`. A future showcase section is added by writing
one component and inserting one line there. Each should follow the pattern the GP-02
sections now share:

```tsx
<section id="<anchor>" aria-labelledby="<anchor>-heading"
         className="band-paper|band-canvas band-edge-top has-pattern">
  <div aria-hidden className="pattern-grid|pattern-dots|pattern-wash" />
  <div className="shell section-y">
    <SectionHeading id="<anchor>-heading" title={…} lead={…} />
    {/* cards use the `card` utility + `lift` or SpotlightCard */}
  </div>
</section>
```

Expected interfaces and placement, consistent with the GP-master register:

| Future section | Proposed props | Placement in `LandingView` | Reuses |
|---|---|---|---|
| Products | `{ lang, products: LandingProduct[] }` | after `Services` | `Services.tsx` card pattern verbatim, `SpotlightCard`, `card` |
| Portfolio / case studies | `{ lang, cases: LandingCase[] }` | after Products, before `Process` | `card`, `lift`, `pattern-dots`, `SectionHeading` |
| Media | not a section — an image source consumed by the above | — | `storage.ts`, the private `/api/admin/files/[id]` delivery route |
| Blog teasers | `{ lang, posts: LandingPost[] }` | after `Faq`, before `InquiryForm` | `card`, `SectionHeading` |
| CMS-managed section order | `LandingView` maps over an ordered config instead of a fixed list | replaces the hardcoded list | `page_sections` table proposed in GP-04 |

**One known limitation this exposes.** Day Mode band alternation is currently assigned
per-component, so when `publish_testimonials` is off, `About` (canvas) and `Faq` (canvas)
become adjacent and are separated only by a hairline rather than a tone change. This is
visible in the after captures. It is deliberately not fixed here: the correct fix is for
band assignment to be derived from a section's computed position, which requires the
ordered-section config that belongs to **GP-04**. Hardcoding an alternation now would have
to be unpicked then.

---

## 10. Remaining limitations

1. **No axe or full accessibility audit** — contrast only, by measurement; dependency not
   permitted this batch.
2. **No real-device testing** — headless Chromium viewports only; no iOS Safari, no Android.
3. **No field Core Web Vitals** — lab numbers only; no RUM exists for this project.
4. **Production cold-start cause not isolated** — needs Hostinger runtime access.
5. **Day Mode band alternation is position-unaware** (see §9) — deferred to GP-04.
6. **`npm test` still broken** as a harness; `test:vm` is the working runner — unchanged
   from GP-01, out of GP-02 scope.
7. **Bangla typography was verified visually, not by a native reader.** Conjuncts and
   line-breaking render correctly in the captures at all four widths and no clipping was
   observed, but the brief's "natural Bangla typography" is a judgement a fluent reader
   should confirm.
8. **16 components were not touched**, including `InquiryForm` markup and `Footer`. They
   inherit the new tokens but received no compositional work. `Footer` in particular still
   uses its own `max-w-6xl`/`py-16` rather than `shell`/`section-y`.
9. **No section was added or removed**, and no copy was changed — so no invented client
   numbers, credentials, awards, logos, certifications or statistics were introduced
   anywhere. Existing publish toggles and the "hide unavailable trust information"
   behaviour are untouched.

---

## 11. Files changed

Modified — 8 files, +249 / −51:

```
 src/app/globals.css                  | 203 +++++++++++++++++++++++++-----
 src/components/site/About.tsx        |  36 ++++--
 src/components/site/Faq.tsx          |  10 +-
 src/components/site/Header.tsx       |   5 +-
 src/components/site/Hero.tsx         |  12 +--
 src/components/site/Marquee.tsx      |   2 +-
 src/components/site/Services.tsx     |  27 ++--
 src/components/site/Testimonials.tsx |   5 +-
```

Added:

```
 tests/e2e/gp02-evidence.spec.ts        responsive + screenshot evidence (17 assertions)
 tests/e2e/gp02-contrast.spec.ts        WCAG AA contrast measurement (6 tests)
 tests/e2e/gp02-perf.spec.ts            warm lab vitals (2 tests)
 docs/growth-platform/GP-02-IMPLEMENTATION-REPORT.md
 docs/growth-platform/evidence/before/  32 PNGs
 docs/growth-platform/evidence/after/   32 PNGs
```

Not modified: `next.config.mjs`, `package.json`, `db/schema.sql`, every file under
`src/app/api/`, `src/lib/`, and `src/app/admin/`.

One environment action outside the repository: `npx playwright install chromium` downloaded
the browser build already pinned by the installed `@playwright/test` 1.56.1. No
`package.json` entry changed.

---

## 12. Local preview

The production build is running for review:

| | |
|---|---|
| **Bangla** | <http://127.0.0.1:3200/> |
| **English** | <http://127.0.0.1:3200/en> |
| Admin (unchanged this batch) | <http://127.0.0.1:3200/admin> |

Use the sun/moon control in the header to compare Day and Night Mode, and the বাং/EN
control for language. Theme choice persists per device and survives a language switch.

A `next dev` server also remains on <http://localhost:3000>. Prefer **3200** for visual
review — it is the production build and carries no dev indicator badge.

---

## 13. Recommended GP-03 scope

GP-03 is the admin design system, and the GP-01 baseline found only 5 reusable admin
components for a surface that 15 later modules must render through. Recommended scope:

1. **Consume the GP-02 token layer, reject its decoration.** The admin panel should use
   `--rb-surface*`, `--rb-line-strong`, the four-step shadow scale, `--rb-step-*` and
   `--rb-focus`, and should apply **none** of `.pattern-*`, `.spotlight`, `.aurora`,
   `.dark-band` or the gradient text utilities. GP-02 kept these separable precisely so
   this choice is available. Note the panel is pinned to light via `.theme-light`.
2. **Data table primitive** — column config, sort, filter, pagination, empty and loading
   states, row selection. Every admin list migrates to it. This is the highest-value piece.
3. **Form system** — field, label, help text, inline error, fieldset, and a save/dirty
   state pattern, reusing the `field-*` utilities GP-02 already tightened.
4. **Feedback primitives** — modal, confirm dialog, toast, inline alert, replacing the
   single existing `Flash`.
5. **Shell and navigation** — responsive sidebar usable at 768px, breadcrumb, page header
   with actions slot.
6. **Dashboard widgets** — stat tile, trend block, recent-activity list; the containers
   GP-14 reporting will later fill.
7. **Document the inventory** as `docs/growth-platform/GP-03-ADMIN-DESIGN-SYSTEM.md`, so
   Batches 4–7 build against a written contract.

Explicitly out of GP-03 scope: any CRUD for products, portfolio, case studies or media
(Batch 4), any tracking (Batch 6), and any schema change.

---

## 14. Verdict

**GP-02 implementation and verification complete. Awaiting owner visual approval.**

All six verification gates pass. Contrast is AA-clean in both themes and both languages
with no regression from baseline, there is no horizontal overflow at any of the four
mandated widths, the production Webpack build succeeds, and 49/49 regression tests pass.

Nothing is staged, committed, pushed or deployed. Review the two themes and two languages
at <http://127.0.0.1:3200/>, then confirm before GP-03 begins.
