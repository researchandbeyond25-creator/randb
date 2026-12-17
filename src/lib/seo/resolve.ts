import { query, queryOne } from '../db';
import { pick, type Lang } from '../i18n';
import { getMedia, mediaUrl } from '../cms/media';

/**
 * GP-07.2 — the one place a page's metadata is decided.
 *
 * Before this, metadata came from `cmsMetadata()` in the page shell, which read the SEO
 * columns of whichever record the page was showing. That stays — the entity fields are
 * still authoritative for an entity page — but it answered nothing for the homepage, the
 * collection indexes or the legal pages, and it had no notion of a site-wide default.
 *
 * ## The fallback hierarchy, in order
 *
 * For every field, the first non-empty value wins:
 *
 *   1. the record's own SEO field (entity pages only — services, products, projects, case
 *      studies), in the requested language, then in the other language;
 *   2. the route's `seo_pages` override, same language rule;
 *   3. the site default in `seo_defaults`;
 *   4. the page's own visible content — its heading, its summary;
 *   5. nothing, which means the field is omitted rather than filled with a guess.
 *
 * Step 5 matters. An empty description is better than a generated one: a search engine
 * writing its own snippet from the page is more accurate than a sentence this system
 * invented, and a fabricated description is a claim nobody checked.
 *
 * ## What this never does
 *
 * It does not contact a search engine, so it never reports indexing status. It does not
 * generate copy. It does not invent a canonical to another site — the column's CHECK makes
 * that structurally impossible, and the resolver only ever emits a same-site path.
 */

export type SeoDefaults = {
  titleSuffix: string;
  description: string;
  ogMediaId: number | null;
  organizationName: string;
  organizationLegalName: string;
  organizationEmail: string;
  organizationPhone: string;
  organizationArea: string;
  sameAs: string[];
  structuredDataEnabled: boolean;
};

type DefaultsRow = {
  title_suffix_bn: string;
  title_suffix_en: string;
  description_bn: string;
  description_en: string;
  og_media_id: number | null;
  organization_name: string;
  organization_legal_name: string;
  organization_email: string;
  organization_phone: string;
  organization_area: string;
  same_as: unknown;
  structured_data_enabled: boolean;
};

export type SeoPageRow = {
  path: string;
  label: string;
  title_bn: string;
  title_en: string;
  description_bn: string;
  description_en: string;
  og_title_bn: string;
  og_title_en: string;
  og_description_bn: string;
  og_description_en: string;
  og_media_id: number | null;
  canonical: string;
  noindex: boolean;
  nofollow: boolean;
  in_sitemap: boolean;
  sitemap_priority: string | number;
  is_managed: boolean;
  updated_at: string;
};

/**
 * The requested language, then the other, then nothing.
 *
 * `pick` from the i18n module already implements exactly this, and reusing it is the point:
 * a second language-fallback rule in the SEO layer would eventually disagree with the one
 * the visible page uses, and the metadata would describe a different page than the body.
 */
const either = (lang: Lang, bn: string, en: string) => pick(lang, bn, en);

const FALLBACK_DEFAULTS: SeoDefaults = {
  titleSuffix: 'Research & Beyond',
  description: '',
  ogMediaId: null,
  organizationName: 'Research & Beyond',
  organizationLegalName: '',
  organizationEmail: '',
  organizationPhone: '',
  organizationArea: '',
  sameAs: [],
  structuredDataEnabled: false,
};

/**
 * The site-wide defaults.
 *
 * Returns the shipped fallback when the row is unreachable rather than throwing: a database
 * hiccup should cost a page its title suffix, not its existence.
 */
export async function seoDefaults(lang: Lang): Promise<SeoDefaults> {
  const row = await queryOne<DefaultsRow>(
    `SELECT title_suffix_bn, title_suffix_en, description_bn, description_en, og_media_id,
            organization_name, organization_legal_name, organization_email, organization_phone,
            organization_area, same_as, structured_data_enabled
       FROM seo_defaults WHERE id`,
  ).catch(() => null);
  if (!row) return FALLBACK_DEFAULTS;

  return {
    titleSuffix: either(lang, row.title_suffix_bn, row.title_suffix_en) || FALLBACK_DEFAULTS.titleSuffix,
    description: either(lang, row.description_bn, row.description_en),
    ogMediaId: row.og_media_id,
    organizationName: row.organization_name.trim(),
    organizationLegalName: row.organization_legal_name.trim(),
    organizationEmail: row.organization_email.trim(),
    organizationPhone: row.organization_phone.trim(),
    organizationArea: row.organization_area.trim(),
    sameAs: Array.isArray(row.same_as) ? row.same_as.filter((v): v is string => typeof v === 'string') : [],
    structuredDataEnabled: row.structured_data_enabled,
  };
}

/** One route's override, by its Bangla path. `/en/...` is normalised away by the caller. */
export async function seoPage(path: string): Promise<SeoPageRow | null> {
  return queryOne<SeoPageRow>('SELECT * FROM seo_pages WHERE path = $1', [path]).catch(() => null);
}

export async function seoPages(): Promise<SeoPageRow[]> {
  return query<SeoPageRow>('SELECT * FROM seo_pages ORDER BY sitemap_priority DESC, path').catch(() => []);
}

/** `/en/services` and `/services` are the same page; the Bangla path is the key. */
export function bnPathOf(path: string): string {
  if (path === '/en') return '/';
  return path.startsWith('/en/') ? path.slice(3) : path;
}

export type ResolvedSeo = {
  title: string;
  /** The title with the site suffix applied, as it appears in the tab. */
  fullTitle: string;
  description: string;
  canonicalPath: string;
  ogTitle: string;
  ogDescription: string;
  ogImagePath: string | null;
  ogImageAlt: string;
  noindex: boolean;
  nofollow: boolean;
  /** Where each decided field came from, for the admin preview and diagnostics. */
  sources: Record<'title' | 'description' | 'canonical' | 'ogImage' | 'robots', string>;
};

export type EntitySeoInput = {
  title?: string;
  description?: string;
  canonical?: string;
  noindex?: boolean;
  nofollow?: boolean;
  ogTitle?: string;
  ogDescription?: string;
  ogMediaId?: number | null;
  ogMediaUrl?: string | null;
  ogMediaAlt?: string | null;
};

/**
 * Resolves one page's metadata, and says where each value came from.
 *
 * `sources` exists so the admin preview is not a second implementation of this logic. A
 * preview that recomputed the hierarchy would eventually disagree with the pages, and the
 * owner would trust the screen.
 */
export async function resolveSeo(input: {
  lang: Lang;
  /** The Bangla path of the page, e.g. `/services/data-analysis`. */
  path: string;
  /** The page's own visible heading, used when no SEO title is set anywhere. */
  fallbackTitle: string;
  /** The page's own summary, used when no SEO description is set anywhere. */
  fallbackDescription?: string;
  entity?: EntitySeoInput;
}): Promise<ResolvedSeo> {
  const path = bnPathOf(input.path);
  const [defaults, page] = await Promise.all([seoDefaults(input.lang), seoPage(path)]);

  const entity = input.entity ?? {};
  const pageTitle = page ? either(input.lang, page.title_bn, page.title_en) : '';
  const pageDescription = page ? either(input.lang, page.description_bn, page.description_en) : '';

  const title = entity.title?.trim() || pageTitle || input.fallbackTitle.trim();
  const titleSource = entity.title?.trim()
    ? 'record'
    : pageTitle
      ? 'route override'
      : 'page heading';

  const description =
    entity.description?.trim() || pageDescription || input.fallbackDescription?.trim() || defaults.description || '';
  const descriptionSource = entity.description?.trim()
    ? 'record'
    : pageDescription
      ? 'route override'
      : input.fallbackDescription?.trim()
        ? 'page summary'
        : defaults.description
          ? 'site default'
          : 'none — omitted rather than invented';

  const selfPath = input.lang === 'bn' ? path : `/en${path === '/' ? '' : path}`;
  const canonicalPath = entity.canonical?.trim() || page?.canonical.trim() || selfPath;
  const canonicalSource = entity.canonical?.trim() ? 'record' : page?.canonical.trim() ? 'route override' : 'this page';

  const noindex = entity.noindex === true || page?.noindex === true;
  const nofollow = entity.nofollow === true || page?.nofollow === true;

  // The image: the record's, then the route's, then the site default, then the brand card
  // shipped with the site. Resolved to a path; the absolute URL is built by the caller,
  // which is the only place that knows the origin.
  let ogImagePath = entity.ogMediaUrl ?? null;
  let ogImageAlt = entity.ogMediaAlt ?? '';
  let imageSource = ogImagePath ? 'record' : '';
  if (!ogImagePath) {
    const mediaId = page?.og_media_id ?? defaults.ogMediaId;
    if (mediaId) {
      const media = await getMedia(mediaId).catch(() => null);
      if (media) {
        ogImagePath = media.external_url ?? mediaUrl(media.id);
        ogImageAlt = pick(input.lang, media.alt_bn, media.alt_en);
        imageSource = page?.og_media_id ? 'route override' : 'site default';
      }
    }
  }
  if (!ogImagePath) {
    ogImagePath = '/brand/og.png';
    imageSource = 'shipped brand card';
  }

  const suffix = defaults.titleSuffix;
  const fullTitle = suffix && title !== suffix ? `${title} | ${suffix}` : title;

  return {
    title,
    fullTitle,
    description,
    canonicalPath,
    ogTitle: entity.ogTitle?.trim() || (page ? either(input.lang, page.og_title_bn, page.og_title_en) : '') || title,
    ogDescription:
      entity.ogDescription?.trim() ||
      (page ? either(input.lang, page.og_description_bn, page.og_description_en) : '') ||
      description,
    ogImagePath,
    ogImageAlt: ogImageAlt || title,
    noindex,
    nofollow,
    sources: {
      title: titleSource,
      description: descriptionSource,
      canonical: canonicalSource,
      ogImage: imageSource,
      robots: noindex ? 'marked noindex' : 'indexable',
    },
  };
}
