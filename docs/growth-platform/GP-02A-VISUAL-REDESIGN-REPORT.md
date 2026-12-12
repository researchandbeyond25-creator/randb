# GP-02A — Substantial Public Website Visual Redesign

**Status:** complete, awaiting owner visual approval.
**Date:** 2026-12-11
**Scope:** public marketing site only. No admin, schema, API-contract, tracking or dependency changes.
**Not started:** GP-03.

GP-02 was rejected because the change was carried almost entirely by tokens — shadows, background
colours, typography, spacing — across 7 of 23 components, leaving every section's composition as it
was. GP-02A changes the composition itself: what elements exist in each section, how they are
grouped, and where they sit relative to one another. The Day Mode surface treatment for the hero,
process and consultation bands has been reconsidered as the brief required, so Day Mode is no
longer the dark site with lighter cards interleaved.

---

## 1. Actual visual changes, section by section

### Header and navigation
The nav links were loose text sitting directly on the page. They are now a **contained pill group**
with its own border and translucent fill, which gives the bar a defined centre instead of three
unrelated zones. The mobile menu was a plain stacked link list; it is now **numbered rows** with a
trailing arrow per row and an explicit active marker, so the open menu reads as a wayfinding panel
rather than a dropdown.

The un-scrolled header previously hard-coded white text. Because Day Mode's hero is no longer dark,
that produced white-on-near-white. The header now resolves its colour from the band tokens, so it
inverts correctly with the surface beneath it. The wordmark takes a matching `onBand` variant.

### Hero
Previously: a two-column split with three assurance cards floating **below** the band on a negative
margin, half-overlapping the section boundary.

Now:
- A **masthead rule** across the top carrying the logo fan and a `RESEARCH & BEYOND` kicker, which
  establishes an editorial register before the headline.
- An **asymmetric** `1.08fr / 0.92fr` split rather than an even one, so the headline column leads.
- The lead paragraph is constrained to a `58ch` measure instead of running the column's full width.
- The exhibit is framed as a **captioned figure**, not a free-floating image.
- The assurance points moved **inside** the band as a bordered three-column index with `01 / 02 / 03`
  numbering. The floating overlap cards are gone.

**Day Mode:** the hero band is now a light blue-to-violet gradient with navy type. In the baseline it
was the same dark navy in both themes.

### Services
Previously: a uniform 2-column grid of four identical cards — same size, same blue icon tile, same
weight. Nothing signalled which service mattered.

Now an **editorial bento**: the first service becomes a **full-width feature panel** with its own
internal `1.05fr / 0.95fr` split (summary left, capability checklist right, divided by a rule), and
the remaining services sit in a compact row beneath it. Each card carries a **distinct accent**
drawn from a four-entry palette applied by index — icon tile, hairline and the rule under the
checklist all pick it up — so the four services are visually distinguishable rather than
interchangeable. The column count adapts to how many services are published (1 / 2 / 3).

Per-service inquiry behaviour (`data-service-id`) is unchanged.

### About
Previously: a text column beside a vertical stack of stat cards.

Now a **masthead plus narrative** in a `0.9fr / 1.1fr` split aligned to the baseline, the stats
compressed into a **horizontal hairline-separated strip** (rendered only when stats are published)
rather than a card stack, and the quality points promoted from a bulleted list into **numbered
capability panels** on a responsive 2/3-column grid.

### How We Work
Previously: four numbered steps under a single horizontal line, with no structure on mobile.

Now the steps are **panels seated on a rail**: the desktop rail still draws itself through the four
nodes, and mobile gains a **continuous vertical spine** running through the numbered nodes, which
the baseline had no equivalent of. Panels are equal height so the row has a single baseline.

**Day Mode:** this band is now light. The node fill follows a token so the markers stay legible in
both themes.

### Testimonials and FAQ
Both gained section kickers and revised heading composition, aligning them with the editorial
register used elsewhere. These are the lightest-touch sections in this module.

### Consultation form
The surrounding composition changed; the form itself did not. The information column is now
**sticky** against the scrolling form, and the fields are grouped into two labelled
`<fieldset>` blocks — *Your contact details* and *About the project* — each with a ruled legend,
replacing one undifferentiated field run.

**Day Mode:** the consultation band is light, with the form card lifted off it on a band shadow.

**Unchanged by design:** validation, submission, rate limiting, reference-code handling, UTM
forwarding and the API contract. The diff in `InquiryForm.tsx` is layout and grouping only.

### Footer
Previously: three uneven columns in which contact details, address, hours and the social row were
one undifferentiated stack, then a thin legal strip.

Now a **closing CTA band** sits at the top of the footer, below it up to four labelled groups —
brand and social / navigation / contact / location and hours — and the legal strip places copyright
and policy links on one baseline. Each optional group renders only when the owner has published
content for it, and the grid template follows the number of groups that actually render.

---

## 2. Components modified

Fourteen files, 1,079 insertions and 311 deletions.

| File | Δ | Nature of change |
|---|---|---|
| `src/app/globals.css` | +305 | Feature-band token system (light/dark), band text/line/chip utilities, per-service accent hooks, fieldset legend |
| `src/components/site/Footer.tsx` | +323 | Full recomposition; conditional groups |
| `src/components/site/Services.tsx` | +189 | Full recomposition into feature panel + bento |
| `src/components/site/Hero.tsx` | +140 | Full recomposition; masthead, asymmetric split, internal index |
| `src/components/site/About.tsx` | +104 | Full recomposition; stat strip, capability panels |
| `src/components/site/Header.tsx` | +76 | Contained nav pill, numbered mobile menu, band-aware colour |
| `src/components/site/Process.tsx` | +73 | Panels on a rail; new mobile spine |
| `src/components/site/SectionHeading.tsx` | +53 | New `kicker` and `align` props; band-token colour resolution |
| `src/components/site/InquiryForm.tsx` | +48 | Layout and fieldset grouping only |
| `src/components/site/Faq.tsx` | +24 | Kicker and heading composition |
| `src/components/site/Logo.tsx` | +20 | `onBand` variant |
| `src/lib/i18n.ts` | +20 | 12 kicker strings (bn + en), 2 footer labels, 2 fieldset legends |
| `src/components/site/Testimonials.tsx` | +13 | Kicker and heading composition |
| `src/components/site/Marquee.tsx` | +2 | Spacing alignment |

Four verification specs are added under `tests/e2e/` (`gp02-evidence`, `gp02-contrast`, `gp02-perf`,
`gp02a-sections`). They are test-only and are not part of the shipped site.

The token layer from GP-02 was kept and extended rather than replaced, so the accepted technical
improvements from that module remain in force.

---

## 3. Before and after evidence

Both sets were captured against a **production build** (`next build --webpack`, then `next start`)
of the respective tree — the baseline from the pre-GP-02 code, the redesign from the current tree —
under identical viewport, locale, theme and reduced-motion settings. 52 images per set.

| | Baseline | Redesign |
|---|---|---|
| Full landing page, 16 combos | `docs/growth-platform/evidence/gp02a-before/<lang>-<theme>-<width>.png` | `docs/growth-platform/evidence/gp02a-after/<lang>-<theme>-<width>.png` |
| Viewport hero, 16 combos | `…/gp02a-before/<lang>-<theme>-<width>-hero.png` | `…/gp02a-after/<lang>-<theme>-<width>-hero.png` |
| Named sections, 20 | `…/gp02a-before/sections/<lang>-<theme>-<section>.png` | `…/gp02a-after/sections/<lang>-<theme>-<section>.png` |

`<lang>` is `bn` or `en`; `<theme>` is `light` or `dark`; `<width>` is `360`, `768`, `1280` or `1920`;
`<section>` is `hero`, `services`, `process`, `consultation` or `footer`.

The sections the brief named specifically:

| Surface | Baseline | Redesign |
|---|---|---|
| Desktop hero | `gp02a-before/sections/en-light-hero.png` | `gp02a-after/sections/en-light-hero.png` |
| Services | `gp02a-before/sections/en-light-services.png` | `gp02a-after/sections/en-light-services.png` |
| How We Work | `gp02a-before/sections/en-light-process.png` | `gp02a-after/sections/en-light-process.png` |
| Consultation form | `gp02a-before/sections/en-light-consultation.png` | `gp02a-after/sections/en-light-consultation.png` |
| Footer | `gp02a-before/sections/en-light-footer.png` | `gp02a-after/sections/en-light-footer.png` |
| Full landing page | `gp02a-before/en-light-1280.png` | `gp02a-after/en-light-1280.png` |
| Mobile landing page | `gp02a-before/en-light-360.png` | `gp02a-after/en-light-360.png` |

Full-page height changed in **all sixteen** language × theme × width combinations, which is an
objective signal that layout — not only colour — moved:

| Combination | Baseline | Redesign |
|---|---|---|
| en 1280 | 1280×5867 | 1280×6254 |
| en 1920 | 1920×5867 | 1920×6334 |
| en 768 | 768×6775 | 768×7710 |
| en 360 | 360×9454 | 360×9850 |
| bn 1280 | 1280×5740 | 1280×6063 |
| bn 1920 | 1920×5740 | 1920×6143 |
| bn 768 | 768×6622 | 768×7642 |
| bn 360 | 360×9064 | 360×9510 |

In the baseline, 1920 and 1280 produced identical page heights in both languages — the layout did
not respond to the extra width. They now differ.

---

## 4. Regression and build results

All run against the final tree; the production server was confirmed to be serving the new build
(new `svc-card` / `band-chip` markup present in the response) rather than a stale process.

| Check | Command | Result |
|---|---|---|
| Type check (app) | `npm run typecheck` | Pass, no errors |
| Type check (tests) | `npm run typecheck:test` | Pass, no errors |
| Lint | `npm run lint` | Pass, no errors or warnings |
| Unit tests | `npm run test:vm` | **9 files, 49 tests, all passed** |
| Production build | `npm run build` | **Compiled successfully**, Next.js 16.4.6 (webpack) |
| Public smoke (e2e) | `E2E_SAFE=true … public-smoke` | 2 passed (desktop + mobile) |
| Visual evidence | `gp02-evidence`, `gp02a-sections` | 17 + 4 passed |
| Contrast | `gp02-contrast` | 6 passed |
| Performance | `gp02-perf` | 2 passed |

**Contrast (WCAG 2.1 AA).** Every rendered text node is measured against its resolved backdrop; where
the backdrop is a gradient, the node is scored against the gradient's **worst** stop, so the figure
is a lower bound rather than an average.

```
bn/light: 80 nodes measured, 0 below AA
bn/dark:  78 nodes measured, 0 below AA
en/light: 79 nodes measured, 0 below AA
en/dark:  79 nodes measured, 0 below AA

[header/light] transparent over hero:     13.20:1
[header/light] solid bar when scrolled:    5.13:1
[header/dark]  transparent over hero:     15.72:1
[header/dark]  solid bar when scrolled:    7.80:1
```

One **real regression was found and fixed during this module**: making the Day Mode hero light left
the header's hard-coded `text-white` at **1.10:1** against it. Routing the header through the band
tokens brought it to **13.20:1**. This is recorded because the harness caught a defect the redesign
introduced, not as a claim of improvement over the baseline — the baseline was already AA-clean, so
the honest claim for the rest of the page is **no contrast regression**.

**Performance**, warm lab vitals, median of three runs against the production build:

```
/     LCP 272ms   FCP 272ms   TTFB 31ms   load 178ms
/en   LCP 388ms   FCP 388ms   TTFB 50ms   load 152ms
```

Both well inside the 2,500 ms LCP budget. These are local-network figures and are not a prediction of
production timings; the cold-start TTFB gap recorded in GP-01 is a hosting characteristic and is
untouched by this module.

---

## 5. Remaining limitations

1. **No production deployment or commit.** Nothing is staged, committed, pushed or deployed. The
   changes exist only in the local working tree, per the brief.
2. **Evidence rendered against the local database.** The local seed has no contact details, social
   links, address, hours, testimonials or published stats. The footer therefore shows its two-group
   fallback in the screenshots; production, which has this content, will render three or four
   groups. The About stat strip and the testimonials section are likewise unexercised by the local
   evidence. These paths are conditional and type-checked but are **not visually verified against
   production content**.
3. **Service names render in English in the Bangla view.** Service titles come from the database and
   are not translated. This is pre-existing content behaviour, not introduced here, and was left
   alone because translating owner-authored content is out of scope.
4. **Testimonials and FAQ received the lightest treatment.** Both gained kickers and heading
   composition changes but keep their underlying layout. If the owner wants those two recomposed to
   the same degree as Hero, Services and Footer, that is a further pass.
5. **Contrast is measured, not exhaustively enumerated.** The harness walks rendered text nodes on
   the landing page in four language/theme combinations. States that require interaction — open
   mobile menu, focused and errored form fields, expanded FAQ items — are not covered by the
   automated sweep.
6. **Screenshots are Chromium only**, at reduced motion, with the fixed header pinned to `absolute`
   so full-page captures do not paint the bar mid-page. Safari and Firefox rendering is not covered.
7. **Four new e2e specs are untracked.** They are verification instruments for this module and have
   not been wired into any CI job.

---

## 6. Local preview

```
http://127.0.0.1:3200
```

Bangla landing page: `http://127.0.0.1:3200/`
English landing page: `http://127.0.0.1:3200/en`

This is a **production build** (`npm run build` with the Hostinger-compatible Webpack configuration,
served by `next start -p 3200`), not the dev server, so it reflects what a deployment would render.
Theme follows the OS light/dark setting and the in-page toggle; the language toggle is in the header.

To rebuild and serve it again:

```bash
npm run build
npx next start -p 3200
```

---

**Awaiting owner visual approval before GP-03.**
