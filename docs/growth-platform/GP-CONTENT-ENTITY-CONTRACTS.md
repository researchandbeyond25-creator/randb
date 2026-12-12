# GP — Content Entity Contracts

**Implemented in:** `src/lib/content/types.ts` (the shapes), `db/migrations/0001-cms-foundation.sql`
(the tables), `src/lib/cms/` (persistence and resolvers).
**Status:** **implemented in GP-04.** The contracts below held: no presentation component
was rewritten. §9 records what GP-04 added beyond them.

Every presentation component built in GP-02B accepts one of the *plain* types below. None reads the
database, resolves a language, or decides whether something is published. GP-04 therefore needs to
supply data in these shapes and nothing else — no presentation component should need rewriting.

---

## 1. Two layers

| Layer | Shape | Who produces it |
|---|---|---|
| **Record** | `ProductRecord`, `ProjectRecord`, `CaseStudyRecord` — bilingual field pairs (`name_bn` / `name_en`), publishing controls | The CMS / database (GP-04) |
| **Plain** | `Product`, `Project`, `CaseStudy`, … — one language resolved, publishing already applied | The data layer, passed to components |

This mirrors the existing `Service` → `LandingService` split, so the pattern is already established
in the codebase.

---

## 2. Shared building blocks

### `PublishControls` — on every manageable entity

| Field | Type | Notes |
|---|---|---|
| `status` | `'draft' \| 'published'` | Only `published` reaches a public route |
| `sort_order` | `number` | Ascending; ties broken by id |
| `is_featured` | `boolean` | Promotes into the section's featured slot |

### `MediaRef`

| Field | Type | Notes |
|---|---|---|
| `id` | `string` | |
| `url` | `string` | Served through the existing authenticated file route, never a public bucket URL |
| `alt` | `string` | Required; empty only when `decorative` is true |
| `decorative` | `boolean?` | |
| `width`, `height` | `number?` | |
| `frame` | `'none' \| 'browser' \| 'phone' \| 'tablet'` | Device frame drawn around a screenshot |

### `Cta`

| Field | Type | Notes |
|---|---|---|
| `intent` | `CtaIntent` | One of the eight below |
| `label` | `string` | |
| `href` | `string` | **Required.** A CTA without one is dropped before render |
| `external` | `boolean?` | Adds `target="_blank"` and `rel="noopener noreferrer"` |
| `variant` | `'primary' \| 'secondary' \| 'ghost' \| 'link'` | |

`CtaIntent`: `consultation`, `discuss-project`, `quotation`, `product-demo`, `similar-project`,
`whatsapp`, `explore-service`, `explore-product`.

Each rendered CTA emits `data-cta-intent`, which is the hook a future analytics module would use —
GP-02B installs no tracking.

### `SeoMeta`

`title?`, `description?`, `canonical?`, `og_image?`, `noindex?` — absent fields fall back to page defaults.

### `SectionConfig` — one row of the Homepage Section Manager

`key: SectionKey`, `enabled: boolean`, `sort_order: number`, `variant?: string`,
`heading?: { kicker?, title, lead? }`.

---

## 3. Product

Owned digital products and reusable solutions. **Not** completed client work.

### `ProductRecord`

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | number | ✓ | |
| `slug` | string | ✓ | Unique; shared across both languages |
| `name_bn` / `name_en` | string | ✓ | |
| `tagline_bn` / `tagline_en` | string | | One line |
| `description_bn` / `description_en` | string | ✓ | |
| `category` | string | ✓ | |
| `logo` | MediaRef? | | |
| `cover` | MediaRef? | | Card and hero image |
| `gallery` | MediaRef[] | | Featured panel shows the first 2 |
| `demo_video` | MediaRef? | | |
| `features_bn` / `features_en` | string[] | | Card shows the first 4 |
| `benefits_bn` / `benefits_en` | string[] | | Featured panel shows the first 5 |
| `tech_stack` | string[] | | Not translated |
| `availability` | `available \| beta \| coming-soon \| retired` | ✓ | |
| `pricing_model` | `free \| one-time \| subscription \| custom-quote` | ✓ | |
| `price_visible` | boolean | ✓ | False hides the price and the CTA asks for a quotation |
| `price_label_bn` / `price_label_en` | string | | |
| `demo_url` | string? | | |
| `website_url` | string? | | |
| `primary_cta` / `secondary_cta` | Cta? | | |
| `seo` | SeoMeta | | |
| *(+ PublishControls)* | | ✓ | |

**Plain `Product`** collapses the pairs: `name`, `tagline`, `description`, `features`, `benefits`,
`priceLabel` (null when `price_visible` is false), `ctas: Cta[]`, `isFeatured`.

---

## 4. Project

Actual completed client work.

### `ProjectRecord`

| Field | Type | Required | Notes |
|---|---|---|---|
| `id`, `slug` | | ✓ | |
| `title_bn` / `title_en` | string | ✓ | |
| `summary_bn` / `summary_en` | string | ✓ | |
| `category` | `website \| software \| research \| data-analysis \| ai-ml \| automation \| digital-solution` | ✓ | |
| `client_name` | string? | | **Only rendered when `client_permission` is true** |
| `client_permission` | boolean | ✓ | Defaults false |
| `sector_bn` / `sector_en` | string | ✓ | Shown in place of the client name |
| `completed_on` | string? | | |
| `cover`, `gallery`, `video` | MediaRef | | |
| `tech_tags` | string[] | | |
| `live_url` | string? | | Omitted → no "view live" link |
| `related_service_ids` | number[] | | |
| `overview_*`, `requirement_*`, `challenge_*`, `approach_*`, `solution_*` | string | | Detail template |
| `deliverables_bn` / `deliverables_en` | string[] | | |
| `results` | `{label, value}[]` | | Only figures the owner can evidence |
| `results_verified` | boolean | ✓ | Drives the note under the figures |
| `seo` | SeoMeta | | |
| *(+ PublishControls)* | | ✓ | |

**Confidentiality rule, enforced in the data layer:** resolve `clientName` to `client_name` only when
`client_permission` is true, otherwise `null`. The component cannot reveal a name the record did not
permit, because it never receives it.

**Verification rule:** `results_verified: false` makes the UI label the figures as owner-reported.
Never set it true without client-approved evidence.

`ProjectDetail` extends `Project` with the long-form fields for the detail template.

---

## 5. Case study

Evidence-based storytelling. Either narrates an existing project or stands alone.

| Field | Type | Notes |
|---|---|---|
| `project_id` | number \| null | **Set → references a project** (no duplication). **Null → standalone research.** Exactly one. |
| `problem_*`, `methodology_*`, `solution_*`, `implementation_*` | string | The four narrative beats |
| `outcomes` | `{label, value}[]` | |
| `outcomes_verified` | boolean | Drives the verification note |
| `cover`, `visuals` | MediaRef | |
| `related_project_ids`, `related_service_ids` | number[] | |

**Relationship rule.** A case study that sets `project_id` must not restate the project's title,
summary, client, sector, cover or tech tags — GP-04 reads those from the project. It stores only the
narrative and the outcomes. This is what prevents two drifting copies of the same engagement.

---

## 6. Industry, technology, team, insight

| Entity | Fields |
|---|---|
| `Industry` | `id`, `slug`, `name`, `summary`, `icon`, `needs: string[]`, `href?` |
| `TechnologyGroup` | `id`, `name`, `summary` (what the tools are used *for*), `items: TechnologyItem[]` |
| `TechnologyItem` | `name`, `logo: MediaRef \| null` — a logo only where the owner holds display rights |
| `TeamMember` | `id`, `name`, `role`, `bio`, `qualifications: string[]`, `photo`, `links[]` |
| `Insight` | `id`, `slug`, `title`, `excerpt`, `category`, `published_on`, `reading_minutes`, `cover`, `href` |

---

## 7. Supporting content

| Entity | Fields |
|---|---|
| `AnnouncementContent` | `id`, `message`, `cta`, `starts_at`, `ends_at`, `dismissible` |
| `WhyUsPoint` | `title`, `text`, `icon` |
| `FinalCtaContent` | `title`, `lead`, `ctas: Cta[]` |
| `Capability` | `pillar: research \| intelligence \| technology`, `title`, `summary`, `icon`, `href?` |
| `ServiceCategory` | `key`, `title`, `summary`, `icon`, `service_ids: number[]`, `href?` |

**Announcement scheduling is resolved server-side** by `resolveAnnouncement()` in
`src/lib/content/announcement.ts`, not in the component. Reading the clock during render makes a
component impure and risks a server/client mismatch.

---

## 8. The bundle

```ts
type BusinessContent = {
  announcement, capabilities, serviceCategories, products, projects,
  caseStudies, industries, technologies, team, insights, whyUs, finalCta
}
```

Every list may legitimately be empty; the section registry then hides the matching section.
`EMPTY_BUSINESS_CONTENT` is the zero value.

---

## 9. What GP-04 must implement

1. **Tables** for product, project, case study, industry, technology group, technology item, team
   member, insight, announcement, why-us point, section config, CTA config and media reference,
   matching the Record types.
2. **Resolvers** producing the plain types: apply `status`, sort by `sort_order`, pick the language,
   null `clientName` unless `client_permission`, drop CTAs with no `href`, and run
   `resolveAnnouncement`.
3. **Admin forms** per the control matrix in `GP-CMS-CONTROL-MATRIX.md`.
4. **Media handling** through the existing private file route. No public bucket URLs, no public
   uploads.

What GP-04 must **not** do: rebuild the presentation components. They are complete and take these
shapes already.

### Every manageable entity must support

Draft/published · preview · enable/disable · display order · featured selection · bilingual content ·
layout variant (where offered) · media selection · SEO metadata.

---

## 9. What GP-04 implemented, and what it added

### The contracts held

Every Record type became a table with the same bilingual column pairs. Every plain type is
produced by a resolver in `src/lib/cms/resolve.ts`. **No presentation component was
rewritten**, which was the point of this document. Fourteen of them gained one optional
prop, `presentation`, whose absence means the component renders exactly as it did before.

### Added: the publishing model is data, not a flag

The Record types carried `status` as a field. GP-04 implements publishing as two copies of
the row instead:

- The live columns are always the working **draft**.
- `published_snapshot JSONB` holds the row as it was when Publish was last pressed.
- **Every public page reads the snapshot**, through one function, `publishedRows`.

A resolver therefore never has to remember to filter by status: there is no unpublished
data in what it reads. `status` survives as `draft` / `published` / `archived` for the
admin's own filtering.

### Added: the "has unpublished changes" state is derived in SQL

Comparing `updated_at` to `published_at` was implemented first and was wrong in both
directions — see `GP-04-IMPLEMENTATION-REPORT.md` §6. The state now compares the draft
against its own snapshot (`unpublishedChangesSql`), which has no timing window.

### Added: a field-descriptor layer

`src/lib/cms/schema.ts` describes each entity as field groups. One generic list screen and
one generic editor read those descriptors, so nine entities share one implementation
rather than nine. A new entity is a descriptor plus a table, not a new screen.

### Clarified: "every manageable entity must support …"

Against the closing checklist of §8:

| Requirement | State |
| --- | --- |
| Draft / published | Yes, for all nine new entities, services, and the four singletons |
| Preview | Yes — `/preview/[lang]` renders drafts through the same field mappings the public site uses, so it shows what publishing would produce rather than an approximation |
| Enable / disable | Yes. Archive for records, visibility toggle for sections, `is_active` for services |
| Display order | Yes |
| Featured selection | Yes, where the entity has a featured concept |
| Bilingual content | Yes, as paired columns, with a documented fallback to the other language |
| Layout variant | As per-section properties gated by `SECTION_CAPABILITIES`, not as a free variant list — see the control matrix §6 |
| Media selection | Yes, from the central library; never a file path or a URL |
| SEO metadata | Yes, on every entity with a public page |

### Not implemented

`Insight` exists as a type and a section placeholder. There is no table, no admin screen
and no detail route; `DETAIL_ROUTES.insight` is `false`, so a link to one resolves to
null rather than to a dead address. Deferred to GP-18.
