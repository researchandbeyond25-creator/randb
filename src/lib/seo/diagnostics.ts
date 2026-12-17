import { query, queryOne } from '../db';
import { publicSiteUrl } from '../site-url';
import { redirectProblems } from './redirects';
import { seoDefaults, seoPages } from './resolve';

/**
 * GP-07.2 — technical SEO checks, bounded to this site's own content.
 *
 * Every check reads the database or this process's configuration. Nothing crawls anything,
 * including this site: a crawler would be a second renderer with its own idea of what each
 * page contains, and the facts that matter here — which records are published, which are
 * noindex, which have no description, which images have no alternative text — are in the
 * database already.
 *
 * **No indexing status.** Whether Google has indexed a page is not knowable from here and
 * is never reported. "In the sitemap and indexable" means this site is asking to be
 * indexed, which is a different statement and the only one this system can make.
 */

export type SeoFinding = {
  key: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  href?: string;
};

type CountRow = { n: number };

const ENTITIES = [
  { table: 'services', label: 'services', published: 'is_active', path: '/services' },
  { table: 'products', label: 'products', published: "status = 'published'", path: '/products' },
  { table: 'projects', label: 'projects', published: "status = 'published'", path: '/projects' },
  { table: 'case_studies', label: 'case studies', published: "status = 'published'", path: '/case-studies' },
] as const;

export async function seoFindings(): Promise<SeoFinding[]> {
  const findings: SeoFinding[] = [];
  const origin = publicSiteUrl()?.origin;

  if (!origin) {
    findings.push({
      key: 'site_url',
      severity: 'critical',
      title: 'SITE_URL is not set',
      detail:
        'Without it no canonical URL, no language alternate and no sitemap entry can be built as an absolute address. Every other check below is still valid; the links a crawler needs are not.',
    });
  }

  const defaults = await seoDefaults('en');
  if (!defaults.description) {
    findings.push({
      key: 'default_description',
      severity: 'info',
      title: 'No site-wide fallback description',
      detail:
        'A page with no description of its own and no route override will be published without one. That is honest — a search engine writes a snippet from the page, which beats an invented sentence — but a deliberate fallback is usually better.',
      href: '/admin/seo/defaults',
    });
  }
  if (!defaults.structuredDataEnabled) {
    findings.push({
      key: 'structured_data_off',
      severity: 'info',
      title: 'Structured data is switched off',
      detail: 'No Organization, WebSite, BreadcrumbList or Service block is emitted on any page.',
      href: '/admin/seo/defaults',
    });
  }

  // Per-entity metadata coverage, counted in SQL.
  for (const entity of ENTITIES) {
    const row = await queryOne<{ total: number; no_title: number; no_description: number; noindexed: number }>(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE COALESCE(seo_title_bn,'') = '' AND COALESCE(seo_title_en,'') = '')::int             AS no_title,
              COUNT(*) FILTER (WHERE COALESCE(seo_description_bn,'') = '' AND COALESCE(seo_description_en,'') = '')::int AS no_description,
              COUNT(*) FILTER (WHERE seo_noindex)::int                                                                   AS noindexed
         FROM ${entity.table}
        WHERE ${entity.published}`,
    ).catch(() => null);
    if (!row || row.total === 0) continue;

    if (row.no_description > 0) {
      findings.push({
        key: `${entity.table}_no_description`,
        severity: 'info',
        title: `${row.no_description} of ${row.total} published ${entity.label} have no SEO description`,
        detail:
          'Each falls back to its own summary, which is usually fine. Where the summary is long or starts mid-sentence, a written description reads better in a result.',
        href: `/admin/seo/pages`,
      });
    }
    if (row.no_title > 0) {
      findings.push({
        key: `${entity.table}_no_title`,
        severity: 'info',
        title: `${row.no_title} of ${row.total} published ${entity.label} use their heading as the title`,
        detail: 'That is the designed fallback, not a fault. A separate SEO title is only needed where the heading is long.',
      });
    }
    if (row.noindexed > 0) {
      findings.push({
        key: `${entity.table}_noindex`,
        severity: 'warning',
        title: `${row.noindexed} published ${entity.label} are marked "keep out of search engines"`,
        detail:
          'Published and noindex at once is a deliberate combination — a page reachable by link but not by search. Worth confirming it was intended, because it is also what a mistaken tick looks like.',
      });
    }
  }

  // Managed routes with nothing written.
  const pages = await seoPages();
  const bare = pages.filter((page) => page.is_managed && !page.title_en.trim() && !page.title_bn.trim());
  if (bare.length > 0) {
    findings.push({
      key: 'routes_without_title',
      severity: 'info',
      title: `${bare.length} managed route${bare.length === 1 ? '' : 's'} have no SEO title`,
      detail: `${bare.map((p) => p.path).join(', ')} fall back to their own headings. Valid, but not deliberate.`,
      href: '/admin/seo/pages',
    });
  }
  const outOfSitemap = pages.filter((page) => page.is_managed && !page.in_sitemap);
  if (outOfSitemap.length > 0) {
    findings.push({
      key: 'routes_out_of_sitemap',
      severity: 'info',
      title: `${outOfSitemap.length} managed route${outOfSitemap.length === 1 ? '' : 's'} are excluded from the sitemap`,
      detail: outOfSitemap.map((p) => p.path).join(', '),
      href: '/admin/seo/pages',
    });
  }
  const contradictory = pages.filter((page) => page.in_sitemap && page.noindex);
  if (contradictory.length > 0) {
    findings.push({
      key: 'sitemap_contradiction',
      severity: 'critical',
      title: `${contradictory.length} route${contradictory.length === 1 ? ' is' : 's are'} both in the sitemap and marked noindex`,
      detail: `${contradictory.map((p) => p.path).join(', ')}. The sitemap asks a crawler to index a page the page itself refuses. Pick one.`,
      href: '/admin/seo/pages',
    });
  }

  // Alternative text, which is an accessibility fact before it is an SEO one.
  const media = await queryOne<{ total: number; no_alt: number }>(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE COALESCE(alt_bn,'') = '' AND COALESCE(alt_en,'') = '')::int AS no_alt
       FROM media_assets WHERE kind = 'image'`,
  ).catch(() => null);
  if (media && media.no_alt > 0) {
    findings.push({
      key: 'media_alt',
      severity: 'warning',
      title: `${media.no_alt} of ${media.total} images have no alternative text`,
      detail:
        'An image with no alternative text is invisible to a screen reader. Where an image is purely decorative that is correct; where it carries meaning it is a defect.',
      href: '/admin/media',
    });
  }

  // Redirect hygiene.
  for (const problem of await redirectProblems()) {
    findings.push({
      key: `redirect_${problem.kind}_${problem.source}`,
      severity: problem.kind === 'loop' || problem.kind === 'self' ? 'critical' : 'info',
      title:
        problem.kind === 'loop'
          ? `Redirect loop at ${problem.source}`
          : problem.kind === 'self'
            ? `Redirect points at itself: ${problem.source}`
            : `Redirect chain from ${problem.source}`,
      detail: problem.detail,
      href: '/admin/seo/redirects',
    });
  }

  // Duplicate canonical targets: two pages claiming to be the same page.
  const duplicates = await query<{ canonical: string; n: number }>(
    `SELECT canonical, COUNT(*)::int AS n
       FROM seo_pages WHERE canonical <> '' GROUP BY canonical HAVING COUNT(*) > 1`,
  ).catch(() => []);
  for (const row of duplicates) {
    findings.push({
      key: `duplicate_canonical_${row.canonical}`,
      severity: 'warning',
      title: `${row.n} routes claim ${row.canonical} as their canonical`,
      detail: 'Two pages telling a crawler they are the same page means only one will be kept, and not necessarily the one you meant.',
      href: '/admin/seo/pages',
    });
  }

  return findings;
}

/** Counts for the overview, each one a figure this system actually holds. */
export async function seoSummary(): Promise<{
  managedRoutes: number;
  publishedEntities: number;
  noindexEntities: number;
  redirects: number;
  redirectsEnabled: number;
  sitemapEntries: number;
}> {
  const pages = await seoPages();
  let published = 0;
  let noindexed = 0;
  for (const entity of ENTITIES) {
    const row = await queryOne<CountRow>(
      `SELECT COUNT(*)::int AS n FROM ${entity.table} WHERE ${entity.published}`,
    ).catch(() => null);
    published += row?.n ?? 0;
    const hidden = await queryOne<CountRow>(
      `SELECT COUNT(*)::int AS n FROM ${entity.table} WHERE ${entity.published} AND seo_noindex`,
    ).catch(() => null);
    noindexed += hidden?.n ?? 0;
  }
  const redirects = await queryOne<{ total: number; enabled: number }>(
    'SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_enabled)::int AS enabled FROM url_redirects',
  ).catch(() => null);

  return {
    managedRoutes: pages.filter((p) => p.is_managed).length,
    publishedEntities: published,
    noindexEntities: noindexed,
    redirects: redirects?.total ?? 0,
    redirectsEnabled: redirects?.enabled ?? 0,
    // Both languages of every indexable managed route, plus both languages of every
    // published, indexable entity page. The sitemap route builds the same set.
    sitemapEntries: (pages.filter((p) => p.in_sitemap && !p.noindex).length + (published - noindexed)) * 2,
  };
}
