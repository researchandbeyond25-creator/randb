import { query } from '../db';
import { pick, pickList, type Lang } from '../i18n';
import { resolveAnnouncement } from '../content/announcement';
import type {
  AnnouncementContent,
  BusinessContent,
  Capability,
  CaseStudy,
  FactPair,
  FinalCtaContent,
  Industry,
  PillarKey,
  Product,
  ProductAvailability,
  PricingModel,
  Project,
  ProjectCategoryKey,
  ProjectDetail,
  TeamMember,
  TechnologyGroup,
  WhyUsPoint,
  ProcessStep,
} from '../content/types';
import { ctaMap, toCta, toCtas, type CtaRow } from './cta';
import type { HeroContent } from '../../components/site/Hero';
import type { FooterContent } from '../../components/site/Footer';
import { getMediaMany, toMediaRef, toMediaRefs, type MediaRow } from './media';
import { draftRows, publishedBySlug, publishedRows, type PublishableTable } from './publish';

/**
 * GP-04 — published records in, the shapes GP-02B already renders out.
 *
 * Three invariants live here, and nowhere else needs to know about them:
 *
 *  1. **Only published snapshots are read.** Every query goes through `publishedRows`
 *     or `publishedBySlug`, so there is no route by which a draft reaches a public
 *     page — not through a list, not through a detail page, not through metadata.
 *
 *  2. **The confidentiality rule is applied here, not in a component.** A client name
 *     is copied into the output only when `client_permission` is true. A component
 *     cannot leak a name it was never given.
 *
 *  3. **Unverified figures stay labelled.** `resultsVerified` and `outcomesVerified`
 *     travel with the numbers so the presentation layer can say whose figures they
 *     are. Nothing here ever flips them to true.
 *
 * Everything is loaded in a handful of queries: the snapshots, then one lookup for
 * every media id and one for the CTA library, rather than a query per card.
 */

type Snap = Record<string, unknown>;

const s = (row: Snap, key: string): string => (typeof row[key] === 'string' ? (row[key] as string) : '');
const n = (row: Snap, key: string): number | null => {
  const v = row[key];
  return typeof v === 'number' ? v : v === null || v === undefined ? null : Number(v) || null;
};
const b = (row: Snap, key: string): boolean => row[key] === true;
const arr = (row: Snap, key: string): string[] => (Array.isArray(row[key]) ? (row[key] as string[]) : []);
const ids = (row: Snap, key: string): number[] =>
  Array.isArray(row[key]) ? (row[key] as unknown[]).map(Number).filter((x) => Number.isInteger(x) && x > 0) : [];
const facts = (row: Snap, key: string): FactPair[] =>
  Array.isArray(row[key])
    ? (row[key] as { label?: unknown; value?: unknown }[])
        .map((f) => ({ label: String(f?.label ?? ''), value: String(f?.value ?? '') }))
        .filter((f) => f.label && f.value)
    : [];

/** Every media id any of these snapshots points at, so they load in one query. */
function collectMediaIds(rows: Snap[], single: string[], lists: string[]): number[] {
  const out: number[] = [];
  for (const row of rows) {
    for (const key of single) {
      const id = n(row, key);
      if (id) out.push(id);
    }
    for (const key of lists) out.push(...ids(row, key));
  }
  return out;
}

type Ctx = { lang: Lang; media: Map<number, MediaRow>; ctas: Map<number, CtaRow> };

const ref = (ctx: Ctx, row: Snap, key: string) => {
  const id = n(row, key);
  return id ? toMediaRef(ctx.media.get(id), ctx.lang) : null;
};

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

function toProduct(row: Snap, ctx: Ctx): Product {
  const priceVisible = b(row, 'price_visible');
  return {
    id: Number(row.id),
    slug: s(row, 'slug'),
    name: pick(ctx.lang, s(row, 'name_bn'), s(row, 'name_en')),
    tagline: pick(ctx.lang, s(row, 'tagline_bn'), s(row, 'tagline_en')),
    description: pick(ctx.lang, s(row, 'description_bn'), s(row, 'description_en')),
    category: s(row, 'category'),
    logo: ref(ctx, row, 'logo_media_id'),
    cover: ref(ctx, row, 'cover_media_id'),
    gallery: toMediaRefs(ids(row, 'gallery_media_ids'), ctx.media, ctx.lang),
    demoVideo: ref(ctx, row, 'demo_video_media_id'),
    features: pickList(ctx.lang, arr(row, 'features_bn'), arr(row, 'features_en')),
    benefits: pickList(ctx.lang, arr(row, 'benefits_bn'), arr(row, 'benefits_en')),
    techStack: arr(row, 'tech_stack'),
    availability: (s(row, 'availability') || 'available') as ProductAvailability,
    pricingModel: (s(row, 'pricing_model') || 'custom-quote') as PricingModel,
    // A hidden price is hidden here, not styled away later: the label never enters the
    // output, so no view can accidentally reveal it.
    priceLabel: priceVisible ? pick(ctx.lang, s(row, 'price_label_bn'), s(row, 'price_label_en')) || null : null,
    ctas: toCtas([n(row, 'primary_cta_id'), n(row, 'secondary_cta_id')], ctx.ctas, ctx.lang),
    isFeatured: b(row, 'is_featured'),
  };
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

const PROJECT_CATEGORY_LABELS: Record<ProjectCategoryKey, { bn: string; en: string }> = {
  website: { bn: 'ওয়েবসাইট', en: 'Website' },
  software: { bn: 'সফটওয়্যার', en: 'Software' },
  research: { bn: 'গবেষণা', en: 'Research' },
  'data-analysis': { bn: 'ডেটা অ্যানালাইসিস', en: 'Data analysis' },
  'ai-ml': { bn: 'এআই ও মেশিন লার্নিং', en: 'AI and machine learning' },
  automation: { bn: 'অটোমেশন', en: 'Automation' },
  'digital-solution': { bn: 'ডিজিটাল সমাধান', en: 'Digital solution' },
};

function toProject(row: Snap, ctx: Ctx): Project {
  const category = (s(row, 'category') || 'software') as ProjectCategoryKey;
  const permission = b(row, 'client_permission');
  return {
    id: Number(row.id),
    slug: s(row, 'slug'),
    title: pick(ctx.lang, s(row, 'title_bn'), s(row, 'title_en')),
    summary: pick(ctx.lang, s(row, 'summary_bn'), s(row, 'summary_en')),
    category,
    categoryLabel: PROJECT_CATEGORY_LABELS[category]?.[ctx.lang] ?? category,
    // The confidentiality rule. Without written permission the name does not leave
    // this function, and the card shows the sector instead.
    clientName: permission ? s(row, 'client_name') || null : null,
    sector: pick(ctx.lang, s(row, 'sector_bn'), s(row, 'sector_en')),
    completedOn: typeof row.completed_on === 'string' ? (row.completed_on as string) : null,
    cover: ref(ctx, row, 'cover_media_id'),
    gallery: toMediaRefs(ids(row, 'gallery_media_ids'), ctx.media, ctx.lang),
    video: ref(ctx, row, 'video_media_id'),
    techTags: arr(row, 'tech_tags'),
    liveUrl: s(row, 'live_url') || null,
    results: facts(row, 'results'),
    resultsVerified: b(row, 'results_verified'),
    relatedServiceIds: ids(row, 'related_service_ids'),
    isFeatured: b(row, 'is_featured'),
  };
}

function toProjectDetail(row: Snap, ctx: Ctx): ProjectDetail {
  return {
    ...toProject(row, ctx),
    overview: pick(ctx.lang, s(row, 'overview_bn'), s(row, 'overview_en')),
    requirement: pick(ctx.lang, s(row, 'requirement_bn'), s(row, 'requirement_en')),
    challenge: pick(ctx.lang, s(row, 'challenge_bn'), s(row, 'challenge_en')),
    approach: pick(ctx.lang, s(row, 'approach_bn'), s(row, 'approach_en')),
    solution: pick(ctx.lang, s(row, 'solution_bn'), s(row, 'solution_en')),
    deliverables: pickList(ctx.lang, arr(row, 'deliverables_bn'), arr(row, 'deliverables_en')),
  };
}

// ---------------------------------------------------------------------------
// Case studies
// ---------------------------------------------------------------------------

function toCaseStudy(row: Snap, ctx: Ctx): CaseStudy {
  return {
    id: Number(row.id),
    slug: s(row, 'slug'),
    title: pick(ctx.lang, s(row, 'title_bn'), s(row, 'title_en')),
    projectId: n(row, 'project_id'),
    problem: pick(ctx.lang, s(row, 'problem_bn'), s(row, 'problem_en')),
    methodology: pick(ctx.lang, s(row, 'methodology_bn'), s(row, 'methodology_en')),
    solution: pick(ctx.lang, s(row, 'solution_bn'), s(row, 'solution_en')),
    implementation: pick(ctx.lang, s(row, 'implementation_bn'), s(row, 'implementation_en')),
    outcomes: facts(row, 'outcomes'),
    outcomesVerified: b(row, 'outcomes_verified'),
    cover: ref(ctx, row, 'cover_media_id'),
    visuals: toMediaRefs(ids(row, 'visual_media_ids'), ctx.media, ctx.lang),
    isFeatured: b(row, 'is_featured'),
  };
}

// ---------------------------------------------------------------------------
// The bundle
// ---------------------------------------------------------------------------

/**
 * How a bundle was read. `published` is the only mode a public page ever uses;
 * `draft` exists for the admin-only preview, which is the single caller allowed to
 * pass it.
 */
export type ReadMode = 'published' | 'draft';

/**
 * Everything the homepage's business sections need, for one language.
 *
 * In `published` mode — the default, and what every public route passes — this reads
 * published snapshots only. In `draft` mode it reads live columns through the same
 * field mappings, so the preview shows what publishing would produce rather than an
 * approximation of it.
 */
export async function getBusinessContent(lang: Lang, mode: ReadMode = 'published'): Promise<BusinessContent> {
  const rowsOf = <T>(table: PublishableTable) => (mode === 'draft' ? draftRows<T>(table) : publishedRows<T>(table));
  const [
    productRows,
    projectRows,
    caseStudyRows,
    industryRows,
    technologyRows,
    whyUsRows,
    processRows,
    teamRows,
    capabilityRows,
    announcementRows,
    finalCtaRows,
    ctas,
  ] = await Promise.all([
    rowsOf<Snap>('products'),
    rowsOf<Snap>('projects'),
    rowsOf<Snap>('case_studies'),
    rowsOf<Snap>('industries'),
    rowsOf<Snap>('technology_groups'),
    rowsOf<Snap>('why_us_points'),
    rowsOf<Snap>('process_steps'),
    rowsOf<Snap>('team_members'),
    rowsOf<Snap>('capabilities'),
    rowsOf<Snap>('announcements'),
    rowsOf<Snap>('final_cta'),
    ctaMap(),
  ]);

  // Technology items are live rows that follow their group's publication state: a
  // published group shows the tools it currently contains, so adding one does not
  // require republishing the group.
  const groupIds = technologyRows.map((g) => Number(g.id)).filter(Boolean);
  const techItems = groupIds.length
    ? await query<{ group_id: number; name: string; logo_media_id: number | null }>(
        `SELECT group_id, name, logo_media_id FROM technologies
          WHERE is_active AND group_id = ANY($1::int[]) ORDER BY sort_order, id`,
        [groupIds],
      )
    : [];

  const mediaIds = [
    ...collectMediaIds(productRows, ['logo_media_id', 'cover_media_id', 'demo_video_media_id'], ['gallery_media_ids']),
    ...collectMediaIds(projectRows, ['cover_media_id', 'video_media_id'], ['gallery_media_ids']),
    ...collectMediaIds(caseStudyRows, ['cover_media_id'], ['visual_media_ids']),
    ...collectMediaIds(industryRows, ['cover_media_id'], []),
    ...collectMediaIds(whyUsRows, ['media_id'], []),
    ...collectMediaIds(teamRows, ['photo_media_id'], []),
    ...techItems.map((t) => t.logo_media_id).filter((id): id is number => typeof id === 'number'),
  ];
  const media = await getMediaMany(mediaIds);
  const ctx: Ctx = { lang, media, ctas };

  const announcement: AnnouncementContent | null = announcementRows.length
    ? {
        id: String(announcementRows[0].id),
        message: pick(lang, s(announcementRows[0], 'message_bn'), s(announcementRows[0], 'message_en')),
        cta: toCta(ctas.get(n(announcementRows[0], 'cta_id') ?? 0), lang),
        starts_at: typeof announcementRows[0].starts_at === 'string' ? (announcementRows[0].starts_at as string) : null,
        ends_at: typeof announcementRows[0].ends_at === 'string' ? (announcementRows[0].ends_at as string) : null,
        dismissible: b(announcementRows[0], 'dismissible'),
      }
    : null;

  const finalCta: FinalCtaContent | null = finalCtaRows.length
    ? (() => {
        const row = finalCtaRows[0];
        const title = pick(lang, s(row, 'title_bn'), s(row, 'title_en'));
        const ctaList = toCtas([n(row, 'primary_cta_id'), n(row, 'secondary_cta_id')], ctas, lang);
        // A closing band with no heading and no button has nothing to say; the section
        // registry then hides it rather than rendering an empty strip.
        if (!title && !ctaList.length) return null;
        return { title, lead: pick(lang, s(row, 'lead_bn'), s(row, 'lead_en')), ctas: ctaList };
      })()
    : null;

  return {
    announcement: resolveAnnouncement(announcement),
    capabilities: capabilityRows.map(
      (row): Capability => ({
        pillar: (s(row, 'pillar') || 'research') as PillarKey,
        title: pick(lang, s(row, 'title_bn'), s(row, 'title_en')),
        summary: pick(lang, s(row, 'summary_bn'), s(row, 'summary_en')),
        icon: s(row, 'icon') || 'general',
        href: '#services',
      }),
    ),
    serviceCategories: [],
    products: productRows.map((row) => toProduct(row, ctx)),
    projects: projectRows.map((row) => toProject(row, ctx)),
    caseStudies: caseStudyRows.map((row) => toCaseStudy(row, ctx)),
    industries: industryRows.map(
      (row): Industry => ({
        id: Number(row.id),
        slug: s(row, 'slug'),
        name: pick(lang, s(row, 'name_bn'), s(row, 'name_en')),
        summary: pick(lang, s(row, 'summary_bn'), s(row, 'summary_en')),
        icon: s(row, 'icon') || 'general',
        needs: pickList(lang, arr(row, 'needs_bn'), arr(row, 'needs_en')),
      }),
    ),
    technologies: technologyRows.map(
      (row): TechnologyGroup => ({
        id: Number(row.id),
        name: pick(lang, s(row, 'name_bn'), s(row, 'name_en')),
        summary: pick(lang, s(row, 'summary_bn'), s(row, 'summary_en')),
        items: techItems
          .filter((t) => t.group_id === Number(row.id))
          .map((t) => ({ name: t.name, logo: t.logo_media_id ? toMediaRef(media.get(t.logo_media_id), lang) : null })),
      }),
    ),
    team: teamRows.map(
      (row): TeamMember => ({
        id: Number(row.id),
        name: s(row, 'name'),
        role: pick(lang, s(row, 'role_bn'), s(row, 'role_en')),
        bio: pick(lang, s(row, 'bio_bn'), s(row, 'bio_en')),
        qualifications: pickList(lang, arr(row, 'qualifications_bn'), arr(row, 'qualifications_en')),
        photo: ref(ctx, row, 'photo_media_id'),
        links: Array.isArray(row.links)
          ? (row.links as { label?: unknown; href?: unknown }[])
              .map((l) => ({ label: String(l?.label ?? ''), href: String(l?.href ?? '') }))
              .filter((l) => l.label && l.href)
          : [],
      }),
    ),
    insights: [],
    whyUs: whyUsRows.map(
      (row): WhyUsPoint => ({
        title: pick(lang, s(row, 'title_bn'), s(row, 'title_en')),
        text: pick(lang, s(row, 'text_bn'), s(row, 'text_en')),
        icon: s(row, 'icon') || 'general',
      }),
    ),
    processSteps: processRows
      .map(
        (row): ProcessStep => ({
          id: Number(row.id) || 0,
          title: pick(lang, s(row, 'title_bn'), s(row, 'title_en')),
          text: pick(lang, s(row, 'text_bn'), s(row, 'text_en')),
        }),
      )
      // A step with no title would render as a numbered node over empty space.
      .filter((step) => step.title),
    finalCta,
  };
}

// ---------------------------------------------------------------------------
// Detail pages
// ---------------------------------------------------------------------------

async function contextFor(rows: Snap[], single: string[], lists: string[], lang: Lang): Promise<Ctx> {
  const [media, ctas] = await Promise.all([getMediaMany(collectMediaIds(rows, single, lists)), ctaMap()]);
  return { lang, media, ctas };
}

export type SeoFields = {
  title: string;
  description: string;
  canonical: string;
  ogMedia: ReturnType<typeof toMediaRef>;
  noindex: boolean;
  /** GP-07.2 additions. Absent on a snapshot published before migration 0010. */
  nofollow: boolean;
  ogTitle: string;
  ogDescription: string;
};

function seoOf(row: Snap, ctx: Ctx): SeoFields {
  return {
    title: pick(ctx.lang, s(row, 'seo_title_bn'), s(row, 'seo_title_en')),
    description: pick(ctx.lang, s(row, 'seo_description_bn'), s(row, 'seo_description_en')),
    canonical: s(row, 'seo_canonical'),
    ogMedia: ref(ctx, row, 'seo_og_media_id'),
    noindex: b(row, 'seo_noindex'),
    nofollow: b(row, 'seo_nofollow'),
    ogTitle: pick(ctx.lang, s(row, 'seo_og_title_bn'), s(row, 'seo_og_title_en')),
    ogDescription: pick(ctx.lang, s(row, 'seo_og_description_bn'), s(row, 'seo_og_description_en')),
  };
}

export async function getPublishedProduct(slug: string, lang: Lang) {
  const row = await publishedBySlug<Snap>('products', slug);
  if (!row) return null;
  const ctx = await contextFor(
    [row],
    ['logo_media_id', 'cover_media_id', 'demo_video_media_id', 'seo_og_media_id'],
    ['gallery_media_ids'],
    lang,
  );
  return { product: toProduct(row, ctx), seo: seoOf(row, ctx), raw: row };
}

export async function getPublishedProject(slug: string, lang: Lang) {
  const row = await publishedBySlug<Snap>('projects', slug);
  if (!row) return null;
  const ctx = await contextFor([row], ['cover_media_id', 'video_media_id', 'seo_og_media_id'], ['gallery_media_ids'], lang);
  return { project: toProjectDetail(row, ctx), seo: seoOf(row, ctx), raw: row };
}

export async function getPublishedCaseStudy(slug: string, lang: Lang) {
  const row = await publishedBySlug<Snap>('case_studies', slug);
  if (!row) return null;
  const ctx = await contextFor([row], ['cover_media_id', 'seo_og_media_id'], ['visual_media_ids'], lang);

  // A linked project supplies the facts rather than the case study restating them, so
  // the two can never drift into different accounts of the same engagement. An
  // unpublished project simply contributes nothing.
  const projectId = n(row, 'project_id');
  const projectRow = projectId ? await publishedRows<Snap>('projects').then((rows) => rows.find((p) => Number(p.id) === projectId)) : null;
  const projectCtx = projectRow
    ? await contextFor([projectRow], ['cover_media_id', 'video_media_id'], ['gallery_media_ids'], lang)
    : null;

  return {
    caseStudy: toCaseStudy(row, ctx),
    summary: pick(lang, s(row, 'summary_bn'), s(row, 'summary_en')),
    evidenceNote: pick(lang, s(row, 'evidence_note_bn'), s(row, 'evidence_note_en')),
    project: projectRow && projectCtx ? toProject(projectRow, projectCtx) : null,
    seo: seoOf(row, ctx),
  };
}

/** Published collections for the public list routes. */
export async function getPublishedProducts(lang: Lang): Promise<Product[]> {
  const rows = await publishedRows<Snap>('products');
  const ctx = await contextFor(rows, ['logo_media_id', 'cover_media_id', 'demo_video_media_id'], ['gallery_media_ids'], lang);
  return rows.map((row) => toProduct(row, ctx));
}

export async function getPublishedProjects(lang: Lang): Promise<Project[]> {
  const rows = await publishedRows<Snap>('projects');
  const ctx = await contextFor(rows, ['cover_media_id', 'video_media_id'], ['gallery_media_ids'], lang);
  return rows.map((row) => toProject(row, ctx));
}

export async function getPublishedCaseStudies(lang: Lang): Promise<CaseStudy[]> {
  const rows = await publishedRows<Snap>('case_studies');
  const ctx = await contextFor(rows, ['cover_media_id'], ['visual_media_ids'], lang);
  return rows.map((row) => toCaseStudy(row, ctx));
}

/** Slugs for the sitemap. Published only, by construction. */
export async function publishedSlugs(table: 'products' | 'projects' | 'case_studies'): Promise<{ slug: string; updated: string | null }[]> {
  const rows = await query<{ slug: string; published_at: Date | null }>(
    `SELECT published_snapshot ->> 'slug' AS slug, published_at
       FROM ${table}
      WHERE status = 'published'
        AND published_snapshot IS NOT NULL
        AND COALESCE((published_snapshot ->> 'seo_noindex')::boolean, false) = false`,
  );
  return rows
    .filter((r) => r.slug)
    .map((r) => ({ slug: r.slug, updated: r.published_at ? r.published_at.toISOString() : null }));
}

// ---------------------------------------------------------------------------
// Hero and footer
// ---------------------------------------------------------------------------

/**
 * The hero and footer rows, read the same way as everything else: the published
 * snapshot for a visitor, the live row for the authenticated preview.
 *
 * Both return null when the owner has never published, and the components then keep
 * their built-in wording. That is what lets the Hero and Footer screens be introduced
 * without changing how the site reads on the day they ship.
 */
async function singletonRow(table: 'hero_content' | 'footer_config', mode: ReadMode): Promise<Snap | null> {
  const column = mode === 'draft' ? `to_jsonb(t) - 'published_snapshot'` : 't.published_snapshot';
  const rows = await query<{ snapshot: Snap | null }>(
    `SELECT ${column} AS snapshot FROM ${table} AS t WHERE t.id = 1`,
  );
  return rows[0]?.snapshot ?? null;
}

export async function getHeroContent(lang: Lang, mode: ReadMode = 'published'): Promise<HeroContent | null> {
  const row = await singletonRow('hero_content', mode);
  if (!row) return null;
  const ctas = await ctaMap();
  return {
    strapline: pick(lang, s(row, 'strapline_bn'), s(row, 'strapline_en')),
    headline: pick(lang, s(row, 'headline_bn'), s(row, 'headline_en')),
    description: pick(lang, s(row, 'description_bn'), s(row, 'description_en')),
    primaryCta: toCta(ctas.get(n(row, 'primary_cta_id') ?? 0), lang),
    secondaryCta: toCta(ctas.get(n(row, 'secondary_cta_id') ?? 0), lang),
  };
}

export async function getFooterContent(lang: Lang, mode: ReadMode = 'published'): Promise<FooterContent | null> {
  const row = await singletonRow('footer_config', mode);
  if (!row) return null;
  const ctas = await ctaMap();
  const social = Array.isArray(row.social_links) ? (row.social_links as unknown[]) : [];
  return {
    tagline: pick(lang, s(row, 'tagline_bn'), s(row, 'tagline_en')),
    closingTitle: pick(lang, s(row, 'closing_title_bn'), s(row, 'closing_title_en')),
    closingLead: pick(lang, s(row, 'closing_lead_bn'), s(row, 'closing_lead_en')),
    closingCta: toCta(ctas.get(n(row, 'closing_cta_id') ?? 0), lang),
    copyright: pick(lang, s(row, 'copyright_bn'), s(row, 'copyright_en')),
    socialLinks: social
      .map((item) => {
        const o = (item ?? {}) as { label?: unknown; href?: unknown };
        return { label: String(o.label ?? ''), href: String(o.href ?? '') };
      })
      .filter((l) => l.label && l.href),
  };
}

// ---------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------

/**
 * A published service, for its own page and the services index.
 *
 * Services keep `is_active` as their single visibility switch — that is what the
 * homepage and the request form already use — and the snapshot is refreshed in step
 * with it (see `refreshServiceSnapshot`). So reading snapshots here does not introduce
 * a second, contradictory notion of whether a service is live.
 */
export type PublicService = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  detail: string;
  features: string[];
  deliverables: string[];
  price: number | null;
  icon: string;
  cover: ReturnType<typeof toMediaRef>;
  cta: ReturnType<typeof toCta>;
  relatedServiceIds: number[];
  isFeatured: boolean;
  seo: SeoFields;
};

async function serviceContext(rows: Snap[], lang: Lang): Promise<Ctx> {
  const [media, ctas] = await Promise.all([
    getMediaMany(collectMediaIds(rows, ['cover_media_id', 'seo_og_media_id'], [])),
    ctaMap(),
  ]);
  return { lang, media, ctas };
}

function toPublicService(row: Snap, ctx: Ctx): PublicService {
  const lang = ctx.lang;
  const base = s(row, 'title');
  return {
    id: Number(row.id) || 0,
    slug: s(row, 'slug'),
    // `title` is the existing single-language service name and stays the fallback, so a
    // service that predates GP-04 reads correctly without being re-entered.
    title: pick(lang, s(row, 'title_bn'), s(row, 'title_en')) || base,
    summary: pick(lang, s(row, 'summary_bn'), s(row, 'summary_en')),
    detail: pick(lang, s(row, 'detail_bn'), s(row, 'detail_en')),
    features: pickList(lang, arr(row, 'features_bn'), arr(row, 'features_en')),
    deliverables: pickList(lang, arr(row, 'deliverables_bn'), arr(row, 'deliverables_en')),
    price: n(row, 'starting_price'),
    icon: s(row, 'icon') || 'general',
    cover: ref(ctx, row, 'cover_media_id'),
    cta: toCta(ctx.ctas.get(n(row, 'primary_cta_id') ?? 0), lang),
    relatedServiceIds: ids(row, 'related_service_ids'),
    isFeatured: b(row, 'is_featured'),
    seo: seoOf(row, ctx),
  };
}

export async function getPublishedServices(lang: Lang): Promise<PublicService[]> {
  const rows = await query<{ snapshot: Snap }>(
    `SELECT published_snapshot AS snapshot FROM services
      WHERE is_active AND published_snapshot IS NOT NULL
      ORDER BY is_featured DESC, sort_order, id`,
  );
  const snaps = rows.map((r) => r.snapshot);
  const ctx = await serviceContext(snaps, lang);
  return snaps.map((row) => toPublicService(row, ctx));
}

export async function getPublishedService(slug: string, lang: Lang): Promise<PublicService | null> {
  const row = await query<{ snapshot: Snap }>(
    `SELECT published_snapshot AS snapshot FROM services
      WHERE is_active AND published_snapshot IS NOT NULL AND published_snapshot ->> 'slug' = $1
      LIMIT 1`,
    [slug],
  );
  if (!row.length) return null;
  const ctx = await serviceContext([row[0].snapshot], lang);
  return toPublicService(row[0].snapshot, ctx);
}

/** Published service slugs for the sitemap. */
export async function publishedServiceSlugs(): Promise<{ slug: string; updated: string | null }[]> {
  const rows = await query<{ slug: string; published_at: Date | null }>(
    `SELECT published_snapshot ->> 'slug' AS slug, published_at FROM services
      WHERE is_active AND published_snapshot IS NOT NULL
        AND COALESCE((published_snapshot ->> 'seo_noindex')::boolean, false) = false`,
  );
  return rows
    .filter((r) => r.slug)
    .map((r) => ({ slug: r.slug, updated: r.published_at ? r.published_at.toISOString() : null }));
}
