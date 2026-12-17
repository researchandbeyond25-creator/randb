import type { MetadataRoute } from 'next';
import { publicSiteUrl } from '@/lib/site-url';
import { publishedServiceSlugs, publishedSlugs } from '@/lib/cms/resolve';
import { seoPages } from '@/lib/seo/resolve';

// SITE_URL is supplied by the host at runtime, not at build time. These metadata routes
// are cached by default, which would bake in an empty origin, so they opt out.
export const dynamic = 'force-dynamic';

/**
 * Both language versions of every public page, at /sitemap.xml.
 *
 * Three rules, each enforced where the data is rather than restated here:
 *
 *  - Only published records appear. A draft has no snapshot, so it cannot be listed.
 *  - A record marked "keep out of search engines" is excluded, matching the `noindex`
 *    its own page sends. A page that says one thing in its metadata and another in the
 *    sitemap is worse than either.
 *  - GP-07.2: a fixed route appears only if its row in `seo_pages` says it should, with the
 *    priority recorded there. That row is also what the page's own metadata is built from,
 *    so a route cannot be noindexed on the page and advertised in the sitemap — the admin
 *    screen refuses that combination, and this route would drop it even if it existed.
 *
 * Unpublishing a record removes it from the sitemap on the next request, and the publish
 * action revalidates this route so that happens immediately.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicSiteUrl()?.origin;
  if (!base) return [];

  const pair = (
    path: string,
    changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'],
    priority: number,
    lastModified?: string | null,
  ): MetadataRoute.Sitemap => {
    const bn = path === '/' ? `${base}/` : `${base}${path}`;
    const en = path === '/' ? `${base}/en` : `${base}/en${path}`;
    const alternates = { languages: { bn, en } };
    const when = lastModified ? { lastModified } : {};
    return [
      { url: bn, changeFrequency, priority, alternates, ...when },
      { url: en, changeFrequency, priority: Math.max(0.1, Number((priority - 0.1).toFixed(2))), alternates, ...when },
    ];
  };

  const [managed, products, projects, caseStudies, services] = await Promise.all([
    seoPages(),
    publishedSlugs('products'),
    publishedSlugs('projects'),
    publishedSlugs('case_studies'),
    publishedServiceSlugs(),
  ]);

  // The managed rows are the authority on which fixed routes are listed and at what
  // priority. A route with no row at all is not listed: a sitemap entry nobody has
  // approved is exactly the kind of quiet default this registry exists to remove.
  const listed = new Map(
    managed.filter((row) => row.in_sitemap && !row.noindex).map((row) => [row.path, Number(row.sitemap_priority)]),
  );
  const fixed = (path: string, changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency']): MetadataRoute.Sitemap => {
    const priority = listed.get(path);
    return priority === undefined ? [] : pair(path, changeFrequency, priority);
  };

  const collection = (
    segment: string,
    rows: { slug: string; updated: string | null }[],
  ): MetadataRoute.Sitemap => {
    // An empty collection page is a promise of content that does not exist, so it is not
    // listed at all while it has no published records.
    if (rows.length === 0) return [];
    const index = fixed(`/${segment}`, 'weekly');
    // Detail pages follow their collection: if the owner has taken the collection out of
    // the sitemap, listing twenty pages that hang beneath it would defeat the decision.
    if (index.length === 0) return [];
    const priority = Math.max(0.1, (listed.get(`/${segment}`) ?? 0.8) - 0.1);
    return [...index, ...rows.flatMap((row) => pair(`/${segment}/${row.slug}`, 'monthly', priority, row.updated))];
  };

  return [
    ...fixed('/', 'monthly'),
    ...collection('services', services),
    ...collection('products', products),
    ...collection('projects', projects),
    ...collection('case-studies', caseStudies),
    ...fixed('/privacy', 'yearly'),
    ...fixed('/terms', 'yearly'),
    ...fixed('/cookies', 'yearly'),
  ];
}
