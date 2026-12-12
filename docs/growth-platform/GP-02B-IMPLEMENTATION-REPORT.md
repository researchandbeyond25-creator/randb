# GP-02B — Business Website Architecture, Product & Project Showcase

**Status:** complete, awaiting owner visual and architectural approval.
**Date:** 2026-12-11
**Not started:** GP-03.

GP-02A is preserved as the visual foundation: its token system, responsive work and technical
protections carry forward and are extended, not replaced. No previous audit is repeated here.

---

## 1. Implemented business website improvements

### Positioning

The site now presents a research, intelligence and technology business rather than an academic
consultancy alone.

| | English | Bangla |
|---|---|---|
| Headline | Transforming Research into Intelligence, Ideas into Technology | গবেষণা থেকে ইন্টেলিজেন্স, আইডিয়া থেকে টেকনোলজি |
| Tagline | Bridging cutting-edge research with next-gen IT, AI & data-driven solutions. *(preserved verbatim)* | অত্যাধুনিক গবেষণার সঙ্গে নতুন প্রজন্মের আইটি, এআই ও ডেটাভিত্তিক সমাধানের সেতুবন্ধন। |

The lead copy was rewritten to span all three pillars. No capability, credential or commercial claim
was added.

### Hero — the GP-02A review items

The review flagged headline width, desktop balance and brand prominence.

- **Headline promoted out of the narrow copy column to the full container measure.** Confined to the
  column it broke across *five* ragged lines at 1280px. It now sets in **two**, with the figure
  beside the supporting copy where it belongs.
- **Tagline added as a standing strapline** on a rule beneath the headline.
- **Brand prominence**: the masthead wordmark moved from muted small caps to full band text at a
  larger step and wider tracking.

### Capability strip (new)

The three pillars as a gapless three-column band with per-pillar gradient icon tiles, directly under
the hero. This is the only new always-visible content section.

### Section differentiation

The brief forbids repeating one grid background, gradient or card composition. Surfaces and
compositions now alternate deliberately across twelve sections — the full table is in
`GP-PUBLIC-WEBSITE-ARCHITECTURE.md` §7.

### Footer

Completeness work landed in GP-02A; GP-02B corrected the case where an optional group rendered an
empty heading when the owner had published nothing for it.

---

## 2. New reusable sections and components

All data-driven, all returning `null` when empty, none embedding a business record in JSX.

| File | Lines | What it provides |
|---|---|---|
| `src/lib/content/types.ts` | 488 | Typed contracts for every entity |
| `src/lib/content/sections.ts` | 139 | Section registry, default order, renderable predicate |
| `src/lib/content/defaults.ts` | 64 | The approved pillars and closing-CTA configuration |
| `src/lib/content/announcement.ts` | 26 | Server-side scheduling window |
| `src/components/site/BusinessSections.tsx` | 109 | Renders one section by key |
| `business/primitives.tsx` | 230 | `CtaLink`, `CtaRow`, `MediaFrame`, `TagList`, `Pill`, `CheckList`, `FactGrid`, `VideoBadge` |
| `business/ProjectShowcase.tsx` | 213 | Featured project, category filter, project cards |
| `business/ProductShowcase.tsx` | 156 | Featured product panel, product cards, collection |
| `business/CaseStudies.tsx` | 109 | Problem → methodology → solution → outcome |
| `business/Insights.tsx` | 95 | Lead article plus compact list |
| `business/AnnouncementBar.tsx` | 89 | Scheduled, dismissible announcement |
| `business/CapabilityStrip.tsx` | 80 | The three pillars |
| `business/TeamGrid.tsx` | 65 | Verified team profiles, slotted into About |
| `business/TechExpertise.tsx` | 65 | Grouped tools with usage descriptions |
| `business/Industries.tsx` | 61 | Audience cards with needs |
| `business/WhyUs.tsx` | 58 | Differentiator panels |
| `business/FinalCta.tsx` | 35 | Closing conversion band |
| `src/lib/fixtures/showcase.ts` | 502 | Labelled synthetic fixtures (preview only) |
| `src/app/dev/showcase/page.tsx` + `layout.tsx` | 125 | The isolated preview |

Modified: 17 files, **+1,424 / −340**, including 284 lines of new bilingual strings in `i18n.ts`.

### Section architecture

Nineteen supported section types. `LandingView` no longer hard-codes a JSX sequence: it resolves an
ordered list from the registry and renders it. A section reaches the page only when it is **enabled
AND has real content**, so the public site cannot show a heading above empty space, and a section
lights up on its own once the owner publishes to it.

On the homepage today: hero, capabilities, services, technology, process, about, FAQ, consultation,
footer. Hidden for want of content: announcement, products, projects, case studies, industries,
why-us, testimonials, insights, final CTA.

### The technology section supersedes rather than replaces the marquee

The brief allows "replace or extend". Replacing outright would have removed real published content,
since no grouped technology records exist yet. The marquee is the fallback; the grouped showcase
takes over once the owner publishes groups.

---

## 3. Product and project showcase capabilities

**Products** — owned digital products and reusable solutions. Featured panel with gallery and demo
video, plus a card collection. Supports every attribute the brief lists: bilingual name, tagline and
description, slug, category, logo, cover, gallery, demo video, features, benefits, technology stack,
availability, pricing model, **price visibility**, demo URL, website URL, primary and secondary CTA,
featured selection, display order, publication status and SEO metadata.

**Projects** — actual completed work. Featured project with verified results, client-side category
filtering, technology tags, device-framed screenshots, video affordance, live link and a *Start a
similar project* CTA. The detail template contract covers overview, requirement, challenge,
approach, solution, technology, deliverables, gallery, verified results, related services and CTA.

**Case studies** — problem, methodology, solution, implementation and outcomes. A case study either
references an existing project (`project_id` set, so the record is not duplicated) or stands alone
as independent research.

### Three honesty guards are structural, not editorial

1. **`CtaLink` renders nothing without an `href`.** An intent with no destination cannot become a
   dead button.
2. **`ProjectCard` never receives a client name unless permission was granted.** The resolver nulls
   it and the card falls back to the sector, so the component *cannot* leak it.
3. **`FactGrid` always prints a verification note.** An unverified figure is labelled owner-reported
   rather than shown as a measured result.

---

## 4. Public homepage and preview URLs

| | URL |
|---|---|
| Business homepage (Bangla) | `http://127.0.0.1:3200/` |
| Business homepage (English) | `http://127.0.0.1:3200/en` |
| Showcase preview | `http://localhost:3000/dev/showcase?lang=en&state=populated` |

The homepage is a **production build** (`next build --webpack`, served by `next start -p 3200`). The
preview is development-only and must be viewed on the dev server.

Preview parameters: `lang=bn|en`, `state=populated|single|empty`. The banner at the top of the
preview switches between all six combinations.

### Containment — four independent guards, all verified

| Guard | Verified |
|---|---|
| `notFound()` when `NODE_ENV === 'production'` | **404** against the production build |
| `noindex, nofollow, nocache` metadata | Asserted in `gp02b-showcase` |
| Absent from `sitemap.ts` | Not added |
| `/dev` disallowed in `robots.txt` | Confirmed in the served `robots.txt` |

An automated test asserts no fixture content appears on `/` or `/en`. Scanning the production HTML
for `Sample`, `নমুনা`, `SAMPLE`, `sample-` and `DEVELOPMENT PREVIEW` returns **zero** matches.

The preview renders through the **same `LandingView` and the same section registry** as the real
homepage — no parallel rendering path, so what is approved there is what the CMS will drive.

---

## 5. CMS control matrix summary

Full detail in `GP-CMS-CONTROL-MATRIX.md`.

- **19 public sections** mapped to **17 managers**. Four already exist (Services, Testimonials,
  FAQs, Inquiries) and must not be rebuilt.
- **22 shared admin UI components** derived from the matrix — bilingual field pairs, repeatable
  lists, fact-pair editor with verification toggle, slug field, SEO panel, CTA editor, destination
  picker, media picker, alt-text enforcement, reorder list, draft/publish toggle, preview, Section
  Manager board, confidentiality gate.
- **Seven guardrails** the admin must not allow around, each currently guaranteed by the
  presentation layer.

The single most important component is the **destination picker**: resolving CTA and navigation
targets only to existing published routes makes "no broken links" structural rather than a matter of
care.

---

## 6. Screenshot evidence

| Set | Path | Count |
|---|---|---|
| Business homepage — full page and hero, 2 langs × 2 themes × 4 widths | `docs/growth-platform/evidence/gp02b-home/` | 32 |
| Showcase preview — full page, 2 langs × 2 themes × {360, 1280} | `docs/growth-platform/evidence/gp02b-showcase/` | 8 |
| New business sections — 9 sections × 2 langs × 2 themes | `docs/growth-platform/evidence/gp02b-sections/` | 36 |

Naming: `{lang}-{theme}-{width}.png`, `{lang}-{theme}-{width}-hero.png`, `{lang}-{theme}-{section}.png`.
Sections captured: capabilities, products, projects, case-studies, industries, technology, why-us,
insights, final-cta.

GP-02A's baseline and redesign sets remain at `evidence/gp02a-before/` and `evidence/gp02a-after/`.

---

## 7. Regression and build results

| Check | Command | Result |
|---|---|---|
| Type check (app) | `npm run typecheck` | Pass |
| Type check (tests) | `npm run typecheck:test` | Pass |
| Lint | `npm run lint` | Pass, no errors or warnings |
| Unit tests | `npm run test:vm` | **9 files, 49 tests, all passed** |
| Production build | `npm run build` | **Compiled successfully**, Next.js 16.4.6 (webpack) |
| Public smoke | `E2E_SAFE=true … public-smoke` | 2 passed (desktop + mobile) |
| Homepage evidence | `gp02-evidence` | 17 passed |
| Preview evidence + containment | `gp02b-showcase` | 11 passed |
| Section evidence | `gp02b-sections` | 4 passed |
| Contrast | `gp02-contrast` | 6 passed |
| Performance | `gp02-perf` | 2 passed |

**Contrast (WCAG 2.1 AA).** Gradient backdrops are scored against their *worst* stop, so figures are
a lower bound.

```
Homepage      bn/light 89 · bn/dark 87 · en/light 88 · en/dark 88 nodes — 0 below AA
Preview       bn/light 209 · bn/dark 209 · en/light 209 · en/dark 209 nodes — 0 below AA

[header/light] transparent over hero  13.20:1      solid bar when scrolled  15.08:1
[header/dark]  transparent over hero  15.72:1      solid bar when scrolled  19.45:1
```

**Two real contrast defects were found in the new sections and fixed:**

1. Link CTAs used `--rb-accent` (#1c5fe8), which measured **4.49:1** against the lightest stop of the
   feature-band gradient — just under AA. Switched to `--rb-accent-strong`, which is darker in light
   mode and lighter in dark mode, so it clears AA on every surface. 
2. The active project filter pill was `bg-signal text-white`. In dark mode the accent is a light blue
   (#6ea4ff), giving white-on-light-blue at **2.49:1**. Switched to `text-surface`, which inverts
   with the theme.

Both were caught only because contrast coverage was extended to the preview — the homepage alone
never renders these components. That extension is `GP02_CONTRAST_PREVIEW=1`.

**Performance**, warm lab vitals, median of three against the production build:

```
/     LCP 388ms   FCP 388ms   TTFB 35ms   load 151ms
/en   LCP 432ms   FCP 432ms   TTFB 34ms   load 172ms
```

Well inside the 2,500 ms budget. Local-network figures; not a prediction of production timings.

**Verified behaviours:** both languages, both themes, 360/768/1280/1920; no horizontal overflow at
any width; keyboard-reachable primary CTA with a visible focus ring; existing inquiry behaviour,
validation, UTM forwarding and API contract untouched; all three preview states correct — and the
`empty` state renders exactly the same section set as the real homepage.

---

## 8. Remaining limitations

1. **No deployment, commit or staging.** Everything is in the local working tree.
2. **No persistence.** GP-02B adds no tables and no migrations. Products, projects, case studies,
   industries, technology groups, team and insights exist as contracts and components only; they
   have no storage until GP-04.
3. **Record-backed sections are unverified against real content.** They are exercised by synthetic
   fixtures at realistic lengths, not by owner data. Real content may expose layout cases the
   fixtures do not.
4. **Collection and detail routes are specified, not built.** `/products`, `/projects`,
   `/case-studies`, `/solutions`, `/insights` and campaign pages have documented contracts but no
   implementation, so no navigation entry points at them.
5. **Navigation is unchanged.** Products, Projects, Solutions and Resources are deliberately absent:
   adding them would create broken links. The grouped mega-menu lands when the routes do.
6. **Testimonials unexercised locally.** None published in the local database, so the section is
   hidden in all homepage evidence. The code path is unchanged from GP-02A.
7. **Service titles render in English in the Bangla view.** Pre-existing: titles come from the
   database and are not translated.
8. **Interactive states are not in the automated contrast sweep** — open mobile menu, focused and
   errored fields, expanded FAQ, hover states.
9. **Chromium only**, reduced motion, fixed header pinned for full-page capture.
10. **Six e2e specs are untracked and not wired into CI.**
11. **The pillar descriptions are copy I drafted** from the owner-approved positioning. They assert
    no statistic or credential, but they are wording the owner has not yet reviewed.

---

## 9. Owner content required

Nothing below can be written without the owner. Each item keeps its section hidden until supplied.

**Blocking a hidden section**

| Needed | Unlocks |
|---|---|
| Products: name, tagline, description, features, benefits, stack, availability, pricing, screenshots | Products |
| Projects: title, summary, category, sector, **written client permission** where a client is named, screenshots, technology, and results **with evidence** | Projects |
| Case studies: problem, methodology, solution, implementation, outcomes with evidence | Case studies |
| Industries: which audiences, and the needs of each | Industries |
| Technology groups: categories, members, and what each is used for | Grouped technology showcase |
| Why us: 3–4 differentiators | Why us |
| Team: names, roles, bios, evidenced qualifications, photos | Team block in About |
| Insights: articles | Knowledge and insights |

**Review needed**

- The Bangla headline and tagline translations.
- The three pillar descriptions.
- Whether to publish testimonials and statistics, both currently off in settings.
- Contact details, address and business hours, so the footer shows its full group set.

**Decisions needed**

- Which of the 19 sections should be enabled at launch.
- Whether client names may be published at all, or only sectors.
- Whether a closing CTA band is wanted in addition to the footer's.

**Explicitly not fabricated:** no client, project, outcome, statistic, credential, award, partnership
or testimonial has been invented anywhere in the shipped code. Every invented record lives in
`src/lib/fixtures/showcase.ts`, is prefixed `[Sample]`/`[নমুনা]`, and is unreachable in production.

---

## 10. Recommended GP-03 scope

GP-03 should build the admin **design system**, not the CMS.

**In scope**
1. Admin layout shell — navigation, breadcrumbs, page header, responsive behaviour.
2. The 22 shared components from the control matrix, as a documented library.
3. Form patterns — validation, error summary, dirty-state guard, save/discard.
4. Collection patterns — table, filters, pagination, bulk actions, empty states.
5. **The Section Manager board** as the flagship screen: 19 sections, reorderable, each showing
   enabled state and whether it currently has content.
6. Accessibility parity with the public site: AA contrast, keyboard operation, focus management.
7. Retrofit the four existing managers onto the new system with no behaviour change.

**Out of scope:** new tables or migrations, the new entity persistence (GP-04), expanded lead
capture and CRM (GP-05), blog publishing.

**Build the destination picker early.** It is what makes "no broken links" structural.

**Entry criteria:** owner approval of this report, the architecture and the control matrix.
**Exit criteria:** the component library exists and is documented, and the four existing managers run
on it with no regression.

---

**Awaiting owner visual and architectural approval before GP-03.**
