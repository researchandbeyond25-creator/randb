# GP — Public Website Architecture

**Status:** approved direction implemented in GP-02B; routes beyond the homepage are specified, not built.
**Applies to:** the public marketing website only. Admin is out of scope.

---

## 1. Business positioning

Research & Beyond is presented as a research, intelligence and technology business, not solely an
academic consultancy. Three pillars carry the positioning:

| Pillar | Subtitle | What it covers |
|---|---|---|
| Research | Knowledge & Discovery | Research questions, study design, literature review, methodology |
| Intelligence | Data & AI | Data preparation, statistical analysis, machine learning, explainable AI |
| Technology | Software & Innovation | Web and software solutions, automation, digital tools |

**Hero headline (EN):** Transforming Research into Intelligence, Ideas into Technology
**Hero headline (BN):** গবেষণা থেকে ইন্টেলিজেন্স, আইডিয়া থেকে টেকনোলজি

**Brand tagline (EN, preserved verbatim):** Bridging cutting-edge research with next-gen IT, AI &
data-driven solutions.
**Brand tagline (BN):** অত্যাধুনিক গবেষণার সঙ্গে নতুন প্রজন্মের আইটি, এআই ও ডেটাভিত্তিক সমাধানের সেতুবন্ধন।

The pillars live in `src/lib/content/defaults.ts`, sourced from the i18n dictionaries. They are
positioning copy, not business records — no statistic, credential, client or outcome is asserted.

---

## 2. Section inventory

Nineteen supported section types. This is the inventory the system can render, **not** a homepage
that shows all nineteen at once.

| # | Key | Source of content | On the homepage today |
|---|---|---|---|
| 1 | `announcement` | CMS (GP-04) | Hidden — none configured |
| 2 | `header` | Chrome | Always |
| 3 | `hero` | i18n + settings | Always |
| 4 | `capabilities` | Approved pillars | **Visible** |
| 5 | `services` | `services` table | **Visible** |
| 6 | `products` | CMS (GP-04) | Hidden — no records |
| 7 | `projects` | CMS (GP-04) | Hidden — no records |
| 8 | `case-studies` | CMS (GP-04) | Hidden — no records |
| 9 | `industries` | CMS (GP-04) | Hidden — no records |
| 10 | `technology` | CMS (GP-04), falls back to the tool marquee | **Visible** (marquee) |
| 11 | `why-us` | CMS (GP-04) | Hidden — owner content needed |
| 12 | `process` | i18n | **Visible** |
| 13 | `about` | `settings` + CMS team | **Visible** |
| 14 | `testimonials` | `testimonials` table | Hidden — none published locally |
| 15 | `insights` | CMS (GP-04) | Hidden — no records |
| 16 | `faq` | `faqs` table | **Visible** |
| 17 | `consultation` | Existing inquiry form | Always |
| 18 | `final-cta` | CMS (GP-04) | Hidden — intentionally unconfigured |
| 19 | `footer` | `settings` | Always |

### Why `final-cta` ships unconfigured

The footer already opens with a closing CTA band (GP-02A) and the consultation form sits directly
above it. A third CTA in that run is the repetition the brief warns against. The section stays
enabled, so configuring one in the CMS makes it appear with no code change.

### Why `technology` falls back to the marquee

The brief allows replacing *or extending* the tool marquee. Replacing it outright would have removed
real published content from the live site, since no grouped technology records exist yet. The
grouped showcase therefore supersedes the marquee only once the owner publishes groups.

---

## 3. Conditional rendering

`src/lib/content/sections.ts` holds the whole rule.

```
resolveSections(business, landing, config)
  → config.filter(enabled)
  → sort by sort_order
  → filter by isSectionRenderable(key, business, landing)
```

`isSectionRenderable` returns false for any section whose content is empty. Four sections are
structural (`header`, `hero`, `consultation`, `footer`) and are exempt.

Two consequences:

1. **The public site cannot render a heading above empty space.** A section with nothing in it never
   reaches the page.
2. **Sections light up on their own.** When GP-04 publishes the first product, the products section
   appears without a code change.

`LandingView` iterates the resolved list and calls `renderSection(key, props)`. Ordering is data, not
JSX, which is what makes the future Homepage Section Manager a row edit.

### Default order

```
announcement · header · hero · capabilities · services · products · projects ·
case-studies · industries · technology · why-us · process · about ·
testimonials · insights · faq · consultation · final-cta · footer
```

Rationale: positioning first (hero, pillars), then what we sell (services, products), then proof
(projects, case studies), then fit (industries, technology, why-us), then how we work and who we are
(process, about, testimonials), then resources and objections (insights, FAQ), then conversion.

---

## 4. Navigation architecture

The approved destination set is Home, Services, Products, Projects, Solutions, Resources, About,
Contact.

**What is exposed today:** only Services, How it works, About and FAQ — the anchors that exist — plus
the consultation CTA, language switch and theme switch.

Products, Projects, Solutions and Resources are **deliberately absent from the navigation** because
their routes do not exist yet. The brief is explicit: expose only destinations that exist and are
published, and create no broken links or non-functional menu items. Adding them now would do both.

The navigation becomes a grouped mega-menu in GP-04, when the collection routes below exist. The
contract for that (`SectionConfig`, `Cta`) is already in place.

---

## 5. Route architecture (specified, not built)

Bilingual convention, matching the existing site: **Bangla at the root, English under `/en`.**

| Purpose | Bangla | English |
|---|---|---|
| Home | `/` | `/en` |
| Service collection | `/services` | `/en/services` |
| Service detail | `/services/{slug}` | `/en/services/{slug}` |
| Product collection | `/products` | `/en/products` |
| Product detail | `/products/{slug}` | `/en/products/{slug}` |
| Project collection | `/projects` | `/en/projects` |
| Project detail | `/projects/{slug}` | `/en/projects/{slug}` |
| Case study collection | `/case-studies` | `/en/case-studies` |
| Case study detail | `/case-studies/{slug}` | `/en/case-studies/{slug}` |
| Industry solution | `/solutions/{slug}` | `/en/solutions/{slug}` |
| Insights index | `/insights` | `/en/insights` |
| Insight article | `/insights/{slug}` | `/en/insights/{slug}` |
| Campaign landing | `/c/{slug}` | `/en/c/{slug}` |

### Slug rules

- Lowercase ASCII, digits and hyphens only; no trailing hyphen; 3–60 characters.
- **One slug per entity, shared by both languages.** A Bangla-specific slug would break the
  hreflang pairing and split the page's search signals.
- Immutable once published. A slug change must leave a 301 behind.
- Uniqueness is enforced per entity type, not globally.

### Canonical, hreflang and sitemap

- Canonical is the URL in the language being served; the two languages are not canonicalised to
  each other.
- Each page emits `hreflang` for `bn` and `en`, plus `x-default` pointing at the Bangla URL — the
  pattern already used by the homepage and policy pages.
- A route enters `sitemap.ts` only when it has at least one published record. An empty collection
  route is not published at all.
- Campaign landing pages are `noindex` by default.
- `/dev/*` is disallowed in `robots.txt` and absent from the sitemap.

### Publication rule

No route ships before it has content. A collection route with zero published records, and any
placeholder or "coming soon" page, must not exist — not as an empty page, not in the navigation,
not in the sitemap.

---

## 6. Component inventory

All under `src/components/site/business/`, all data-driven, all returning `null` when empty.

| Component | Renders | Reused by |
|---|---|---|
| `primitives.tsx` → `CtaLink`, `CtaRow` | Conversion CTAs | Every section |
| `primitives.tsx` → `MediaFrame` | Screenshot or image in an optional device frame | Products, projects, case studies, insights, team |
| `primitives.tsx` → `TagList`, `Pill`, `CheckList`, `FactGrid`, `VideoBadge` | Tags, status pills, feature lists, verified figures | Products, projects, case studies, industries |
| `CapabilityStrip` | The three pillars | Homepage |
| `ProductShowcase` + `ProductCard` | Featured product panel, product collection | Homepage, future `/products` |
| `ProjectShowcase` | Featured project, category filter, project cards | Homepage, future `/projects` |
| `CaseStudies` | Problem → methodology → solution → outcome | Homepage, future `/case-studies` |
| `Industries` | Audience cards with needs | Homepage, future `/solutions` |
| `TechExpertise` | Grouped tools with usage descriptions | Homepage |
| `WhyUs` | Differentiator panels on the dark band | Homepage |
| `Insights` | Lead article plus compact list | Homepage, future `/insights` |
| `TeamGrid` | Verified team profiles | Slotted into About |
| `AnnouncementBar` | Scheduled announcement | Page shell |
| `FinalCta` | Closing conversion band | Homepage |

### Honesty guards built into the components

- **`CtaLink` renders nothing without an `href`.** An intent with no destination cannot produce a
  dead button.
- **`FactGrid` always prints a verification note.** An unverified figure is labelled as
  owner-reported rather than presented as a measured result.
- **`ProjectCard` shows a client name only when `clientName` is non-null**, which the data layer sets
  only when `client_permission` is true. Otherwise it shows the sector.
- **`TechExpertise` states what tools are used for** and never implies a certification or partnership.

---

## 7. Visual direction

GP-02A's token system carries forward unchanged and is extended, not replaced.

**Section differentiation.** The brief forbids repeating one grid background, gradient or card
composition. Surfaces now alternate deliberately:

| Section | Surface | Pattern |
|---|---|---|
| Hero | feature band | grid lines + aurora |
| Capabilities | `band-paper` | dots |
| Services | `band-canvas` | none |
| Products | `band-canvas` | none |
| Projects | `band-paper` | grid |
| Case studies | `band-canvas` | none |
| Industries | `band-paper` | wash |
| Technology | `band-canvas` | none |
| Why us | `dark-band` | grid lines |
| About | `band-canvas` | wash + dots |
| Insights | `band-paper` | none |
| Final CTA | `dark-band` | aurora |

Compositions differ too: a bento for services, a wide feature panel plus gallery for products, an
image-led split for the featured project, a narrative dl for case studies, a gapless grid for
technology, and a lead-plus-list for insights.

**Day Mode** uses white and light neutral surfaces with deep navy type. **Night Mode** keeps the navy
and charcoal brand identity. Both resolve through the same band tokens, so a section is authored
once.

---

## 8. Development-only showcase preview

**URL:** `/dev/showcase?lang={bn|en}&state={populated|single|empty}`

Four independent containment guards:

1. `notFound()` when `NODE_ENV === 'production'` — verified returning **404** against a production build.
2. Page metadata sets `noindex, nofollow, nocache`.
3. The route is absent from `sitemap.ts`.
4. `/dev` is disallowed in `robots.txt`.

The preview renders through the **same `LandingView` and the same section registry** as the real
homepage. There is no parallel rendering path, so what the owner approves is what the CMS will drive;
only the data differs.

Fixtures live in `src/lib/fixtures/showcase.ts`, are prefixed `[Sample]` / `[নমুনা]`, use locally
generated inline-SVG placeholder art (no third-party asset, no network request, no licence
question), and are imported by the preview route only. An automated test asserts that none of it
appears on `/` or `/en`.
