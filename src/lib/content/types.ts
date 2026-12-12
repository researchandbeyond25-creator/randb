/**
 * GP-02B — typed content contracts for the business website.
 *
 * Two layers, deliberately separated:
 *
 *   *Record types  — the shape a future CMS row holds. Bilingual fields are paired
 *                    (`name_bn` / `name_en`) and carry the publishing controls every
 *                    manageable entity needs (draft state, order, featured, variant).
 *   Plain types    — the shape a presentation component receives: one language already
 *                    resolved, publishing controls already applied.
 *
 * Presentation components in `src/components/site/business/` accept ONLY the plain
 * types. They never read the database, never resolve a language and never decide
 * whether something is published. That keeps them reusable for the real CMS (GP-04)
 * and for the isolated showcase preview without a second code path.
 *
 * Nothing here is persisted in GP-02B: no schema changes, no migrations. These are the
 * contracts GP-04 implements against, documented in GP-CONTENT-ENTITY-CONTRACTS.md.
 */

// ---------------------------------------------------------------------------
// Shared building blocks
// ---------------------------------------------------------------------------

/** Publishing controls shared by every owner-manageable entity. */
export type PublishControls = {
  /** Only `published` reaches a public route. `draft` is visible in preview only. */
  status: 'draft' | 'published';
  /** Ascending. Ties broken by id. */
  sort_order: number;
  /** Promotes the record into its section's featured slot. */
  is_featured: boolean;
};

/** A reference to a file in the existing private media store. Never a raw external URL. */
export type MediaRef = {
  id: string;
  /** Served through the existing authenticated file route; never a public bucket URL. */
  url: string;
  /** Required. An empty alt is only valid for decorative media, flagged below. */
  alt: string;
  decorative?: boolean;
  width?: number;
  height?: number;
  /**
   * `srcset` value built from the renditions this asset actually has, or absent when
   * it has none (an external reference, or an asset stored before GP-04A). Each
   * candidate points at the same authorised route with a `w=` parameter, so a narrow
   * rendition is exactly as private as the full-size image.
   */
  srcset?: string;
  /** Which device frame to draw around a screenshot, when the section uses one. */
  frame?: 'none' | 'browser' | 'phone' | 'tablet';
};

/** The conversion intents the business website supports. Every CTA must name one. */
export type CtaIntent =
  | 'consultation'
  | 'discuss-project'
  | 'quotation'
  | 'product-demo'
  | 'similar-project'
  | 'whatsapp'
  | 'explore-service'
  | 'explore-product';

/**
 * A resolved call to action. `href` is required and must point at a destination that
 * exists — a section anchor, a published route or an external URL the owner supplied.
 * A CTA with no destination is dropped before it reaches a component, so the public
 * site never renders a button that does nothing.
 */
export type Cta = {
  intent: CtaIntent;
  label: string;
  href: string;
  /** Opens in a new tab and gets rel="noopener noreferrer". */
  external?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost' | 'link';
};

/** Per-entity SEO. Absent fields fall back to the page defaults. */
export type SeoMeta = {
  title?: string;
  description?: string;
  canonical?: string;
  og_image?: MediaRef | null;
  /** Keeps a thin or unverified page out of the index without unpublishing it. */
  noindex?: boolean;
};

/** A short labelled fact. Used by project results and product specs. */
export type FactPair = { label: string; value: string };

// ---------------------------------------------------------------------------
// Section architecture
// ---------------------------------------------------------------------------

/** The 19 supported homepage section types from the approved architecture. */
export type SectionKey =
  | 'announcement'
  | 'header'
  | 'hero'
  | 'capabilities'
  | 'services'
  | 'products'
  | 'projects'
  | 'case-studies'
  | 'industries'
  | 'technology'
  | 'why-us'
  | 'process'
  | 'about'
  | 'testimonials'
  | 'insights'
  | 'faq'
  | 'consultation'
  | 'final-cta'
  | 'footer';

/** One row of the future Homepage Section Manager. */
export type SectionConfig = {
  key: SectionKey;
  enabled: boolean;
  sort_order: number;
  /** Alternate composition for the same data, where a section offers one. */
  variant?: string;
  /** Overrides the section's default heading, kicker and lead. */
  heading?: SectionHeadingContent | null;
};

export type SectionHeadingContent = {
  kicker?: string;
  title: string;
  lead?: string;
};

// ---------------------------------------------------------------------------
// Business pillars and capabilities
// ---------------------------------------------------------------------------

/** Research / Intelligence / Technology. */
export type PillarKey = 'research' | 'intelligence' | 'technology';

export type Capability = {
  pillar: PillarKey;
  title: string;
  summary: string;
  icon: string;
  /** Anchor or route. Omitted when no destination exists yet. */
  href?: string;
};

// ---------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------

/** The approved service category structure. Individual offerings stay owner-authored. */
export type ServiceCategoryKey =
  | 'research-consultancy'
  | 'data-analytics'
  | 'ai-ml'
  | 'software-web'
  | 'automation'
  | 'market-research';

export type ServiceCategory = {
  key: ServiceCategoryKey;
  title: string;
  summary: string;
  icon: string;
  /** Ids of the services that belong to this category. */
  service_ids: number[];
  href?: string;
};

// ---------------------------------------------------------------------------
// Products — owned digital products and reusable solutions
// ---------------------------------------------------------------------------

export type ProductAvailability = 'available' | 'beta' | 'coming-soon' | 'retired';
export type PricingModel = 'free' | 'one-time' | 'subscription' | 'custom-quote';

export type ProductRecord = PublishControls & {
  id: number;
  slug: string;
  name_bn: string;
  name_en: string;
  tagline_bn: string;
  tagline_en: string;
  description_bn: string;
  description_en: string;
  category: string;
  logo: MediaRef | null;
  cover: MediaRef | null;
  gallery: MediaRef[];
  demo_video: MediaRef | null;
  features_bn: string[];
  features_en: string[];
  benefits_bn: string[];
  benefits_en: string[];
  tech_stack: string[];
  availability: ProductAvailability;
  pricing_model: PricingModel;
  /** When false the price is hidden and the CTA asks for a quotation instead. */
  price_visible: boolean;
  price_label_bn: string;
  price_label_en: string;
  demo_url: string | null;
  website_url: string | null;
  primary_cta: Cta | null;
  secondary_cta: Cta | null;
  seo: SeoMeta;
};

/** One language resolved; what `ProductCard` and the product templates receive. */
export type Product = {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  logo: MediaRef | null;
  cover: MediaRef | null;
  gallery: MediaRef[];
  demoVideo: MediaRef | null;
  features: string[];
  benefits: string[];
  techStack: string[];
  availability: ProductAvailability;
  pricingModel: PricingModel;
  priceLabel: string | null;
  ctas: Cta[];
  isFeatured: boolean;
};

// ---------------------------------------------------------------------------
// Projects — actual completed client work
// ---------------------------------------------------------------------------

export type ProjectCategoryKey =
  | 'website'
  | 'software'
  | 'research'
  | 'data-analysis'
  | 'ai-ml'
  | 'automation'
  | 'digital-solution';

export type ProjectRecord = PublishControls & {
  id: number;
  slug: string;
  title_bn: string;
  title_en: string;
  summary_bn: string;
  summary_en: string;
  category: ProjectCategoryKey;
  /** Shown only with written client permission; otherwise a sector label. */
  client_name: string | null;
  client_permission: boolean;
  sector_bn: string;
  sector_en: string;
  completed_on: string | null;
  cover: MediaRef | null;
  gallery: MediaRef[];
  video: MediaRef | null;
  tech_tags: string[];
  live_url: string | null;
  related_service_ids: number[];
  /** Long-form detail template fields. */
  overview_bn: string;
  overview_en: string;
  requirement_bn: string;
  requirement_en: string;
  challenge_bn: string;
  challenge_en: string;
  approach_bn: string;
  approach_en: string;
  solution_bn: string;
  solution_en: string;
  deliverables_bn: string[];
  deliverables_en: string[];
  /** Only figures the owner can evidence. Rendered with its own verification note. */
  results: FactPair[];
  results_verified: boolean;
  seo: SeoMeta;
};

export type Project = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  category: ProjectCategoryKey;
  categoryLabel: string;
  /** Null unless the client gave permission; the card then shows `sector`. */
  clientName: string | null;
  sector: string;
  completedOn: string | null;
  cover: MediaRef | null;
  gallery: MediaRef[];
  video: MediaRef | null;
  techTags: string[];
  liveUrl: string | null;
  results: FactPair[];
  resultsVerified: boolean;
  relatedServiceIds: number[];
  isFeatured: boolean;
};

/** The project detail template's long-form body. */
export type ProjectDetail = Project & {
  overview: string;
  requirement: string;
  challenge: string;
  approach: string;
  solution: string;
  deliverables: string[];
};

// ---------------------------------------------------------------------------
// Case studies
// ---------------------------------------------------------------------------

/**
 * A case study either narrates an existing project (`project_id` set, so the record is
 * not duplicated) or stands alone as independent research. Exactly one of the two.
 */
export type CaseStudyRecord = PublishControls & {
  id: number;
  slug: string;
  title_bn: string;
  title_en: string;
  /** References a project instead of restating it. Null for standalone research. */
  project_id: number | null;
  problem_bn: string;
  problem_en: string;
  methodology_bn: string;
  methodology_en: string;
  solution_bn: string;
  solution_en: string;
  implementation_bn: string;
  implementation_en: string;
  outcomes: FactPair[];
  outcomes_verified: boolean;
  cover: MediaRef | null;
  visuals: MediaRef[];
  related_project_ids: number[];
  related_service_ids: number[];
  seo: SeoMeta;
};

export type CaseStudy = {
  id: number;
  slug: string;
  title: string;
  projectId: number | null;
  problem: string;
  methodology: string;
  solution: string;
  implementation: string;
  outcomes: FactPair[];
  outcomesVerified: boolean;
  cover: MediaRef | null;
  visuals: MediaRef[];
  isFeatured: boolean;
};

// ---------------------------------------------------------------------------
// Industries, technology, team, insights
// ---------------------------------------------------------------------------

export type Industry = {
  id: number;
  slug: string;
  name: string;
  summary: string;
  icon: string;
  /** What this audience typically needs. Owner-authored. */
  needs: string[];
  href?: string;
};

export type TechnologyGroup = {
  id: number;
  name: string;
  /** What the team uses these for. Never a certification or partnership claim. */
  summary: string;
  items: TechnologyItem[];
};

export type TechnologyItem = {
  name: string;
  /** Optional mark. Only ever used where the owner holds the right to display it. */
  logo: MediaRef | null;
};

export type TeamMember = {
  id: number;
  name: string;
  role: string;
  bio: string;
  /** Degrees and credentials the owner can evidence. */
  qualifications: string[];
  photo: MediaRef | null;
  links: { label: string; href: string }[];
};

export type Insight = {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  published_on: string | null;
  reading_minutes: number | null;
  cover: MediaRef | null;
  href: string;
};

// ---------------------------------------------------------------------------
// The business content bundle a page receives
// ---------------------------------------------------------------------------

/**
 * Everything the business sections need, in one language, already filtered to
 * published records. Every list may legitimately be empty — the matching section
 * then renders nothing at all. See `isSectionRenderable` in `./sections`.
 */
export type BusinessContent = {
  announcement: AnnouncementContent | null;
  capabilities: Capability[];
  serviceCategories: ServiceCategory[];
  products: Product[];
  projects: Project[];
  caseStudies: CaseStudy[];
  industries: Industry[];
  technologies: TechnologyGroup[];
  team: TeamMember[];
  insights: Insight[];
  whyUs: WhyUsPoint[];
  processSteps: ProcessStep[];
  finalCta: FinalCtaContent | null;
};

export type AnnouncementContent = {
  id: string;
  message: string;
  cta: Cta | null;
  /** Owner-set window; outside it the bar does not render. */
  starts_at: string | null;
  ends_at: string | null;
  dismissible: boolean;
};

export type WhyUsPoint = {
  title: string;
  text: string;
  icon: string;
};

/**
 * One step of the "How it works" band. The visible number is the step's position in
 * the list, not a stored value, so reordering renumbers without an edit.
 */
export type ProcessStep = {
  id: number;
  title: string;
  text: string;
};

export type FinalCtaContent = {
  title: string;
  lead: string;
  ctas: Cta[];
};

/** An empty bundle. The public homepage uses this until GP-04 supplies real records. */
export const EMPTY_BUSINESS_CONTENT: BusinessContent = {
  announcement: null,
  capabilities: [],
  serviceCategories: [],
  products: [],
  projects: [],
  caseStudies: [],
  industries: [],
  technologies: [],
  team: [],
  insights: [],
  whyUs: [],
  processSteps: [],
  finalCta: null,
};

/**
 * The part of the existing landing payload the section registry needs in order to
 * decide what is renderable. Declared structurally so `src/lib/types.ts` stays the
 * single source of truth for those shapes and nothing has to be kept in step by hand.
 */
export type LandingLikeContent = {
  services: { id: number }[];
  testimonials: { id: number }[];
  faqs: { id: number }[];
  stats: { value: string }[];
  aboutText: string;
};
