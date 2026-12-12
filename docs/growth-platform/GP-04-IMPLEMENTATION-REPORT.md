# GP-04 — Complete Business CMS, Media Library and Website Management

Implementation report. Companion documents:

- `GP-04-DATABASE-MIGRATION-REGISTER.md` — every schema change and how it was verified
- `GP-04-CMS-USER-GUIDE.md` — the owner's guide to running the website
- `GP-04-MEDIA-SECURITY-AND-STORAGE.md` — what the media library stores and refuses
- `GP-04-PRODUCTION-MIGRATION-PLAN.md` — the unexecuted plan, pending approval

---

## 1. What changed, in one paragraph

The homepage now renders published CMS content. Before GP-04 the business sections built
in GP-02B existed only behind a development showcase fed by fixtures; the real homepage
could not show them because there was nowhere for the owner to put the content. GP-04
adds that place: nineteen tables, a central media library, a persistent page builder, nine
descriptor-driven management screens, four hero/navigation/CTA/footer screens, and eight
new public routes with their SEO foundation. The owner can now change what the website
says without a code change, a Git push or a redeployment.

---

## 2. The three decisions everything else follows from

### 2.1 Draft and published are different data, not a flag

Each record's live columns are always the working draft. `published_snapshot` holds a JSON
copy of the row as it was when Publish was last pressed, and **that snapshot is what every
public page reads**. There is exactly one public reader, `publishedRows`, and no second
path that reads live columns.

The consequence is that "drafts never reach the public" is a property of the data model
rather than a rule that each new page has to remember. Unpublishing clears the snapshot
entirely, which is why an unpublished record also leaves the sitemap, the collection page
and the media permission view at the same moment.

### 2.2 Permission is derived, never stored

Two views do the work:

- `published_media` — which asset ids a visitor may fetch, derived from the published
  snapshots of every table that can reference an asset.
- `media_usage` — which records use a given asset.

Neither stores a flag, so neither can drift. An asset becomes public the moment a
published record uses it and stops being public the moment that stops being true.

### 2.3 A control exists only where a component honours it

`SECTION_CAPABILITIES` in `src/lib/cms/page.ts` lists, per section, the properties that
section actually reads. The properties screen renders a control only if the capability is
listed. A section that cannot centre its heading is not offered an alignment control.

This is the honest answer to the brief's "do not offer non-functional controls". The table
sits immediately beside the renderer that consumes it, so adding a property to a component
and forgetting to expose it, or exposing one that does nothing, both show up in one file.

---

## 3. Work packages

### GP-04.1 — Database and CMS foundation, and the media library

- A numbered, checksummed migration runner (`npm run db:migrate`) replacing an
  unversioned baseline script.
- Migration `0001-cms-foundation`: 19 new tables, 2 new views, 21 additive columns on
  `services`. Additive only; see the migration register.
- `media_assets` plus the two derived views, the admin library at `/admin/media`, the
  read-only `GET /api/admin/media` for the in-form picker, and the gated reader at
  `/api/media/[id]`.
- Built **before** the entities that depend on media, so no entity had to be retrofitted
  with image fields.

### GP-04.2 — Page builder, hero, navigation, CTAs, footer

- The read-only Section Manager became a persistent builder at `/admin/pages/home`:
  stored order, per-section visibility, per-section properties, draft preview, publish,
  unpublish, reset to defaults.
- It reuses the **GP-02B section registry** as the single source of section types. There
  is no second registry.
- `src/components/site/presentation.ts` is the only place a presentation property becomes
  a CSS class. Each section applies it to its own element, because every section already
  owns its band and a wrapper would have doubled it.
- Hero, navigation, closing CTA and footer each have their own screen with the same
  save/publish lifecycle, implemented through the same field vocabulary.
- `/admin/ctas` defines reusable buttons whose destinations are validated against what
  exists.

### GP-04.3 — Business showcase management

Nine entities are managed by **one** generic list screen and **one** generic editor,
driven by field descriptors in `src/lib/cms/schema.ts`: products, projects, case studies,
industries, technology groups, why-us points, team members, capabilities, announcements.
Consistency across modules is therefore structural rather than a matter of discipline.

Services were **extended, not rebuilt**. The GP-04 fields live in a second form on the
existing screen with its own action; the original form, its validation schema, its save
action and its inquiry relationship are untouched, and `is_active` remains the single
visibility switch. Testimonials and FAQs keep their existing screens.

Knowledge and Insights remains a boundary, not a feature: the section can be ordered and
styled, but there is no blog implementation. That stays GP-18.

### GP-04.4 — Public website integration

- Collection and detail routes for services, products, projects and case studies, in both
  languages: 16 route files.
- `cmsMetadata` produces title, description, `robots`, canonical, hreflang (bn / en /
  x-default) and Open Graph from each record's own SEO group, with sensible fallbacks.
- The sitemap now lists published records only, excludes anything marked "keep out of
  search engines", and carries language alternates.
- `src/lib/cms/revalidate.ts` invalidates the homepage, the sitemap, and the relevant
  collection and detail pages in both languages when a record is published or unpublished.

---

## 4. Page builder properties, by section

`heading` covers the section's kicker, title and introduction. `responsive` covers
hide-on-mobile and hide-on-desktop. Blank means the section has its own screen instead.

| Section | heading | align | width | columns | background | padding | responsive | source | limit | sort |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| capabilities | ● | ● | ● | | ● | ● | ● | | | |
| services | ● | ● | ● | ● | ● | ● | ● | | ● | |
| products | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| projects | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| case-studies | ● | ● | ● | | ● | ● | ● | ● | ● | ● |
| industries | ● | ● | ● | ● | ● | ● | ● | | ● | |
| technology | ● | ● | ● | | ● | ● | ● | | ● | |
| why-us | ● | ● | ● | ● | | ● | ● | | | |
| process | ● | ● | ● | | | ● | ● | | | |
| about | ● | ● | ● | | ● | ● | ● | | | |
| testimonials | ● | ● | ● | | ● | ● | ● | | ● | |
| insights | ● | ● | ● | | ● | ● | ● | | ● | |
| faq | ● | ● | ● | | ● | ● | ● | | ● | |
| final-cta | | | ● | | | ● | ● | | | |
| announcement, header, hero, consultation, footer | | | | | | | | | | |

### Deliberate exclusions, and why

- **No background on `why-us`, `process` or `final-cta`.** These are dark feature bands
  whose headings render in band colours. Offering a light background would produce
  unreadable text.
- **No columns where the grid is composition, not configuration.** The capability strip is
  a fixed three-up, the FAQ is a two-column split, case studies are a stack, and the
  technology matrix is a matrix. A column control would break each of them.
- **No alignment on `final-cta`.** It renders no `SectionHeading`, so there is nothing to
  align.
- **No properties at all for announcement, header, hero, consultation and footer.** Each
  has its own screen, and duplicating their controls here would create two places to
  change one thing.

### Data source behaviour

`source` chooses all published records, featured only, or a hand-picked list; `limit` caps
how many; `sort` is stored order or newest first. Two cases are handled rather than left
to chance: "featured only" when nothing is featured, and a manual list whose records no
longer exist, both **fall back to all published records** rather than emptying the section.

---

## 5. Verification

Against a Webpack production build (`next build --webpack`) served by `next start`, with
the local PostgreSQL database.

| Gate | Result |
| --- | --- |
| `npm run test:vm` (unit, component, integration, security) | 80 passed, 0 failed — 8 consecutive runs |
| `npx tsc --noEmit` | clean |
| `npm run typecheck:test` | clean |
| `npm run lint` | clean, 0 errors, 0 warnings |
| `npm run build` (Webpack) | succeeded; 58 routes |
| Playwright, full suite, production build | **85 passed, 0 failed, 0 flaky, 95 skipped** |

### Skipped tests, and why (95)

| Count | Spec | Reason |
| --- | --- | --- |
| 30 | `gp02b-sections`, `gp02b-showcase` | Drive `/dev/showcase`, which 404s in a production build by design. Run against the dev server: **16 passed**, 2 passed on retry |
| 17 | `gp02-evidence` | Screenshot capture; desktop project only |
| 10 | `gp03-admin-evidence` | Screenshot capture; desktop project only |
| 10 | `gp04-owner-workflow` | Desktop project only: a serial database lifecycle, not a layout test |
| 10 | `gp04-public-pages` | Desktop project only: it sets its own viewport sizes |
| 6 | `gp03-admin-crud` | Single-project database test |
| 4 | `gp03-admin-a11y` | The component library is a development-only screen |
| 4 | `gp02a-sections` | Screenshot capture; desktop project only |
| 2 | `gp02-perf` | Single-project measurement |
| 2 | `public-smoke` | Requires `E2E_SAFE=true` against a positively verified isolated server |

### The owner's workflow, proved

`tests/e2e/gp04-owner-workflow.spec.ts`, 10 steps, driven entirely through the admin UI:

1. A new product is created as a draft; its public address returns 404 in both languages
   and it is absent from the collection page.
2. The draft is visible in the authenticated preview at `/preview/en`.
3. Publishing puts it on both language pages and into the sitemap.
4. An edit to the published product is saved; the editor says visitors are still on the
   published version; the public page does not contain the edit.
5. Publishing the change makes it public.
6. Taking it off the website returns 404 and removes it from the collection page and the
   sitemap.
7. A project publishes and unpublishes the same way, and its recorded client name is
   **not** in the public response, because permission was not given.
8. A case study follows the same lifecycle.
9. An uploaded image is served to the administrator and listed in the library.
10. The same image returns **404** to an anonymous request, because nothing published
    uses it.

Then every record and the asset are deleted through the UI and their absence asserted.

### Responsive and bilingual

`tests/e2e/gp04-public-pages.spec.ts` publishes one labelled synthetic record of each kind
and checks all 14 new pages at **360, 768, 1280 and 1920 px**, in **light and dark**, in
**both languages** — 112 page measurements. Each page must have no horizontal overflow, a
correct `html lang`, exactly one `h1`, and a visible footer. All pass.

### Accessibility and contrast

The GP-02 contrast measurement (12 tests) and the GP-03 admin accessibility suite (12
tests) both pass against the production build.

**No WCAG compliance claim is made.** What is measured is text contrast against resolved
backgrounds, heading structure, document language, and keyboard-reachable dialogs. That is
not a full WCAG 2.1 AA audit and is not presented as one. No field Core Web Vitals data
exists, so none is reported.

### Test data

Every synthetic record carried `GP-04 TEST` in its name and a `gp04-test-` web address.
After the final full run the database holds **0** products, projects, case studies and
media assets, and the owner's 4 services, 4 testimonials, 8 FAQs, 2 inquiries and 1 admin
account are unchanged. No fictional business content was left anywhere.

---

## 6. Defects found and fixed during GP-04

Four were real, and three of them pre-dated this work.

**1. "Edited since publishing" was decided by a clock.** The state compared
`updated_at > published_at + 1000ms`, which reported *no* unpublished change for an edit
made within a second of publishing, and reported a change for a save that altered
nothing. Replaced with an exact comparison of the draft against its own snapshot in SQL
(`unpublishedChangesSql`). Found by the owner-workflow test on a production build, where
the sequence was fast enough to fall inside the window.

**2. No public page had an `h1`.** Every heading on the new collection and detail pages
was an `h2`, because `SectionHeading` only ever rendered `h2`. A page with no `h1` leaves
anyone navigating by headings with no idea what the page is. `SectionHeading` gained a
`level`, and each page's own title now uses it. Found by the responsive spec.

**3. A case-study link produced `/case-studys/…`.** `destinationHref` pluralised the
entity name by appending `s`. Fixed with an explicit segment map. Pre-existing; invisible
until GP-04 built the routes those links point at.

**4. Two anchor links were dead.** `#consultation` and `#testimonials` did not match the
rendered element ids, which are `#inquiry` and `#reviews`. Fixed with an explicit id map.
Pre-existing.

Two test-infrastructure problems were also fixed, because a verification suite that
fails one run in four cannot be used as evidence:

- **Cross-file environment pollution.** `vi.stubEnv` with `vi.unstubAllEnvs` looks
  file-local but is not: the `vmThreads` pool shares one `process.env`, so one file's
  reset restored another file's stubs mid-test. One security test also assigned absent
  values back, which Node stores as the string `"undefined"`. Replaced with a per-file,
  per-key helper (`tests/setup/env.ts`). The TLS test now passes 8 runs out of 8.
- **`tsconfig.test.json` excluded `.next`**, so Next's generated typed-route helpers were
  invisible and any route file using one failed to typecheck under that config only.

---

## 7. What is not finished

> **This section is the position at the end of GP-04, kept as the record of that
> assignment.** Four of its items were closed by GP-04A and are marked below;
> `GP-04A-HARDENING-REPORT.md` is the current position.

| Item | State |
| --- | --- |
| Verified backup **restore** | ~~**Not proved.** The dump is taken and parses completely (222 objects, 27 table data sections), but restoring it needs a role with `CREATEDB`, which the application role deliberately lacks.~~ **Closed by GP-04A FIX-01:** `npm run db:verify-restore` creates its own throwaway cluster, so no privileged role is needed, and no `RB_VERIFY_ADMIN_URL` exists. A production restore remains a release gate |
| Business content | None invented. Products, projects and case studies are empty and awaiting the owner |
| Image processing | ~~Nothing is resized, re-encoded or stripped of metadata. An uploaded photograph keeps its EXIF data, which can include a location.~~ **Closed by GP-04A FIX-02:** uploads are decoded, stripped, re-encoded as WebP and given responsive renditions |
| Process-step wording | ~~Still compiled into `src/lib/i18n.ts`.~~ **Closed by GP-04A FIX-04:** migration `0002` makes the four steps owner content, carried over verbatim |
| Insights / blog | Section placeholder only. Deferred to GP-18 |
| Delete dialogs on a dev server | ~~The type-to-confirm dialog does not open on the Next dev server — the client component appears not to hydrate there.~~ **Closed by GP-04A FIX-03:** `ConfirmDialog` now unmounts its body when closed instead of resetting it in an effect, which React 19 rejects outright in development. It opens on the first click on both builds, and `tests/e2e/gp04a-delete-dialog.spec.ts` clicks exactly once so a regression cannot pass |
| WCAG 2.1 AA | Not audited. Specific measurements pass; the compliance claim is not made |
| Core Web Vitals | No field data exists |

---

## 8. Scope restrictions observed

No production database migration or write. No destructive migration. No production
storage mutation. No public customer uploads. No fictional business content. No temporary
production CMS. No duplicate component or persistence architecture — the GP-02B section
registry and the existing admin design system were reused, and the Section Manager was
converted rather than replaced. No tracking script. No lead CRM. No checkout or billing.
No blog. No dependency upgrade. No TLS weakening. No credential printed. No unrelated
refactoring. No Git staging, commit, push or deployment.

The unresolved pre-campaign release gates are unchanged, and the original Business OS
roadmap remains suspended rather than cancelled.
