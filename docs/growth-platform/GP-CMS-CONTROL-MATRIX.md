# GP — CMS Control Matrix

**Purpose:** maps every public section to the admin capability that manages it.
**Consumed by:** GP-03 (admin design system) and GP-04 (CMS implementation).
**Status:** **built in GP-04.** This document was a specification until then; the
"Exists today" column below now records what is implemented, and §4 records the one
entry that remains specification.

---

## 1. Section → manager map

| # | Public section | Manager | Entity | Exists today |
|---|---|---|---|---|
| 1 | Announcement bar | `/admin/content/announcements` | `announcements` | **Yes** |
| 2 | Header / navigation | `/admin/pages/navigation` | `nav_items` | **Yes** |
| 3 | Hero | `/admin/pages/hero` | `hero_content` | **Yes** |
| 4 | Capability strip | `/admin/content/capabilities` | `capabilities` | **Yes** |
| 5 | Services | `/admin/services` | `services`, `service_categories` | **Yes** — extended in GP-04, not rebuilt |
| 6 | Products | `/admin/content/products` | `products` | **Yes** |
| 7 | Projects | `/admin/content/projects` | `projects` | **Yes** |
| 8 | Case studies | `/admin/content/case-studies` | `case_studies` | **Yes** |
| 9 | Industries | `/admin/content/industries` | `industries` | **Yes** |
| 10 | Technology | `/admin/content/technology` | `technology_groups`, `technologies` | **Yes** |
| 11 | Why us | `/admin/content/why-us` | `why_us_points` | **Yes** |
| 12 | How we work | `/admin/pages/home` (layout only) | process steps in i18n | Layout yes, wording still in code |
| 13 | About / team | `/admin/content/team` + `/admin/settings` | `team_members`, `settings` | **Yes** |
| 14 | Testimonials | `/admin/testimonials` | `testimonials` | **Yes** — unchanged |
| 15 | Insights | — | — | **No.** Section can be ordered and styled; no records. GP-18 |
| 16 | FAQ | `/admin/faqs` | `faqs` | **Yes** — unchanged |
| 17 | Consultation | `/admin/inquiries` | `inquiries` | **Yes** — unchanged |
| 18 | Final CTA | `/admin/pages/final-cta` | `final_cta` | **Yes** |
| 19 | Footer | `/admin/pages/footer` + `/admin/settings` | `footer_config`, `settings` | **Yes** |
| — | Page layout | `/admin/pages/home` | `homepage_sections`, `page_publications` | **Yes** |
| — | Reusable buttons | `/admin/ctas` | `cta_definitions` | **Yes** |
| — | All routes | SEO group on every record | per-record SEO columns | **Yes** |
| — | All media | `/admin/media` | `media_assets` + 2 derived views | **Yes** |
| — | Campaign pages | — | — | **No.** Not in GP-04's scope |

Four managers existed before GP-04 and were not rebuilt: Services, Testimonials, FAQs,
Inquiries. Services gained a second form for its GP-04 fields; its original form,
validation, save action and inquiry relationship are untouched.

Nine of the new managers are one generic list screen and one generic editor driven by
field descriptors (`src/lib/cms/schema.ts`), not nine separate implementations.

---

## 2. Capabilities per manager

Legend: **D** draft/publish · **O** display order · **F** featured · **B** bilingual · **M** media ·
**S** SEO · **V** layout variant · **E** enable/disable · **P** preview

| Manager | D | O | F | B | M | S | V | E | P | Notes |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| Homepage Section Manager | — | ✓ | — | ✓ | — | — | ✓ | ✓ | Reorder and toggle the 19 sections; override heading, kicker, lead |
| Hero Manager | — | — | — | ✓ | ✓ | — | ✓ | — | Headline, tagline, lead, CTAs, pillars |
| Navigation Manager | ✓ | ✓ | — | ✓ | — | — | ✓ | ✓ | Grouped/mega-menu; **must refuse a link to an unpublished destination** |
| Service Manager | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | Extend the existing screen with categories and media |
| Product Manager | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Gallery, demo video, availability, pricing visibility |
| Project Manager | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | **Client permission gate**; verified-results flag |
| Case Study Manager | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | Links to a project, or standalone |
| Industry Manager | ✓ | ✓ | — | ✓ | ✓ | ✓ | — | ✓ | |
| Technology Manager | ✓ | ✓ | — | ✓ | ✓ | — | — | ✓ | Logos only where display rights are held |
| Team Manager | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | Qualifications must be evidenced |
| Insights Manager | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Publishing itself is a later task |
| Media Library | — | — | — | ✓ | ✓ | — | — | — | Alt text required; private delivery only |
| CTA Manager | — | ✓ | — | ✓ | — | — | ✓ | ✓ | Intent + label + destination |
| Campaign Page Manager | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ | ✓ | `noindex` by default |
| SEO Manager | — | — | — | ✓ | ✓ | ✓ | — | — | Per-entity overrides; sitemap inclusion |
| Footer & Business Settings | — | ✓ | — | ✓ | ✓ | — | — | ✓ | Contact, address, hours, social |
| Testimonial Manager | ✓ | ✓ | ✓ | ✓ | — | — | — | ✓ | Exists |
| FAQ Manager | ✓ | ✓ | — | ✓ | — | — | — | ✓ | Exists |
| Inquiry Manager | — | — | — | — | ✓ | — | — | — | Exists; read + status only |

---

## 3. Shared admin UI components GP-03 must build

Derived from the matrix: every ✓ above needs one of these, so building them once is the difference
between one admin design system and fifteen bespoke screens.

**Editing**
1. Bilingual field pair (BN/EN tabs, per-language validation, "copy from other language")
2. Repeatable list editor (features, benefits, needs, deliverables, qualifications)
3. Rich text / long-form field with a plain-text fallback
4. Fact-pair editor (label + value) with the **verified** toggle and its consequence shown inline
5. Tag input (technology tags, categories)
6. Slug field with availability check, and an immutability warning once published
7. SEO panel (title, description, canonical, OG image, noindex)
8. CTA editor (intent select, label, destination picker)
9. **Destination picker** — resolves only to existing published routes and section anchors; this is
   the control that makes "no broken links" structural rather than a matter of care

**Media**
10. Media picker backed by the private file route
11. Gallery manager with reorder
12. Alt-text field that blocks save unless filled or explicitly marked decorative
13. Device-frame selector (none / browser / phone / tablet)

**Collection**
14. Drag-to-reorder list writing `sort_order`
15. Draft/published toggle with a visible state badge
16. Featured toggle, with a cap where a section shows one featured item
17. Enable/disable switch for sections
18. Bulk status actions

**Review**
19. Preview button opening the public page in draft mode
20. Section Manager board — the 19 sections, reorderable, each showing enabled state and whether it
    currently has content
21. Empty-state panel that names what is missing and why the section is hidden
22. Confidentiality gate for projects: client name stays disabled until `client_permission` is set

---

## 4. Guardrails the admin must enforce

These are product rules, not UI preferences. Each one is currently guaranteed by the presentation
layer; the admin must not create a way around them.

| Rule | Where it holds today | What the admin must do |
|---|---|---|
| No section renders empty | `isSectionRenderable` | Show why a section is hidden; never offer "show anyway" |
| No CTA without a destination | `CtaLink` returns null | Destination required before a CTA can be saved |
| No nav link to a missing route | Not yet exposed | Destination picker lists only published routes |
| Client names need permission | Resolver nulls `clientName` | Permission checkbox gates the name field |
| Unverified figures are labelled | `FactGrid` | Make the consequence visible when toggling `verified` |
| No public file URLs | Private `/api/admin/files/[id]` | Media library never surfaces a bucket URL |
| Synthetic content stays out of production | `/dev` 404s in production | Never seed sample records into the production database |

---

## 5. Recommended GP-03 scope

GP-03 is the admin **design system**, not the CMS.

**In scope**
1. Admin layout shell: navigation, breadcrumbs, page header, responsive behaviour
2. The 22 shared components above, as an admin component library
3. Form patterns: validation, error summary, dirty-state guard, save/discard
4. Collection patterns: table, filters, pagination, bulk actions, empty states
5. The Section Manager board as the flagship screen
6. Accessibility parity with the public site — AA contrast, keyboard operation, focus management
7. Retrofit the four existing managers onto the new system without changing their behaviour

**Out of scope for GP-03**
- New tables or migrations (GP-04)
- Product, project, case study, industry, technology, team, insight persistence (GP-04)
- Expanded lead capture and CRM (GP-05)
- Blog publishing

**Entry criteria:** owner approval of this matrix and of the GP-02B visual direction.
**Exit criteria:** every component above exists, is documented, and the four existing managers run on
it with no regression.

---

## 6. GP-04 outcome, and where it departs from this specification

Recorded here so the matrix is not read as a description of what was built.

| Specified above | What GP-04 built | Why |
| --- | --- | --- |
| Navigation Manager "must refuse a link to an unpublished destination" | A link whose destination no longer resolves is **omitted from the public menu**, and the destination picker only offers what exists | Refusing at save time would mean an owner could not prepare a menu for content they are about to publish, and could not unpublish a record while a menu pointed at it. Omitting at render time makes a dead link impossible in both directions |
| `D` (draft/publish) not expected on the Homepage Section Manager or the Hero Manager | Both have it | The layout and the hero are content like any other; publishing them separately is what lets an owner rearrange the homepage without showing the work in progress |
| Insights Manager, with `D O F B M S V E P` | Not built | GP-04's scope sets the Knowledge and Insights boundary without a blog. The section can be ordered and styled; it has no records. Deferred to GP-18 |
| Campaign Page Manager | Not built | Outside GP-04's scope |
| `V` (layout variant) as a per-manager capability | A per-section property set, gated by `SECTION_CAPABILITIES` | A variant list per manager would have promised appearances the components do not implement. A capability table beside the renderer cannot drift from it |
| Media Library: "Alt text required" | Alt text is **prompted and warned about**, not required | A decorative image correctly has empty alt text. Forcing a word in produces a screen reader reading "image" aloud, which is worse than silence. The library marks assets without a description and content forms warn at the point of use |

Everything else in §1 and §2 was built as specified. The per-section property detail is in
`GP-04-IMPLEMENTATION-REPORT.md` §4, and the owner-facing description is
`GP-04-CMS-USER-GUIDE.md`.
