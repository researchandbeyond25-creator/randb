import type { MetadataRoute } from 'next';
import { policyPath } from '@/components/site/PolicyPage';
import { publicSiteUrl } from '@/lib/site-url';
import { publishedServiceSlugs, publishedSlugs } from '@/lib/cms/resolve';

// SITE_URL is supplied by the host at runtime, not at build time. These metadata routes
// are cached by default, which would bake in an empty origin, so they opt out.
export const dynamic = 'force-dynamic';

/**
 * Both language versions of every public page, at /sitemap.xml.
 *
 * GP-04 adds the CMS-backed pages. Two rules, both enforced in the queries rather than
 * here, so there is no second place to forget them:
 *
 *  - Only published records appear. A draft has no snapshot, so it cannot be listed.
 *  - A record marked "keep out of search engines" is excluded, matching the `noindex`
 *    its own page sends. A page that says one thing in its metadata and another in the
 *    sitemap is worse than either.
 *
 * Unpublishing a record therefore removes it from the sitemap on the next request, and
 * the publish action revalidates this route so that happens immediately.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicSiteUrl()?.origin;
  if (!base) return [];

  const languages = { bn: `${base}/`, en: `${base}/en` };

  const pair = (
    path: string,
    changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'],
    priority: number,
    lastModified?: string | null,
  ): MetadataRoute.Sitemap => {
    const alternates = { languages: { bn: `${base}${path}`, en: `${base}/en${path}` } };
    const when = lastModified ? { lastModified } : {};
    return [
      { url: `${base}${path}`, changeFrequency, priority, alternates, ...when },
      { url: `${base}/en${path}`, changeFrequency, priority: priority - 0.1, alternates, ...when },
    ];
  };

  const [products, projects, caseStudies, services] = await Promise.all([
    publishedSlugs('products'),
    publishedSlugs('projects'),
    publishedSlugs('case_studies'),
    publishedServiceSlugs(),
  ]);

  const collection = (
    segment: string,
    rows: { slug: string; updated: string | null }[],
  ): MetadataRoute.Sitemap =>
    rows.length
      ? [
          ...pair(`/${segment}`, 'weekly', 0.8),
          ...rows.flatMap((row) => pair(`/${segment}/${row.slug}`, 'monthly', 0.7, row.updated)),
        ]
      : [];

  return [
    { url: `${base}/`, changeFrequency: 'monthly', priority: 1, alternates: { languages } },
    { url: `${base}/en`, changeFrequency: 'monthly', priority: 0.9, alternates: { languages } },
    ...collection('services', services),
    ...collection('products', products),
    ...collection('projects', projects),
    ...collection('case-studies', caseStudies),
    ...pair(policyPath('bn', 'privacy'), 'yearly', 0.3),
    ...pair(policyPath('bn', 'terms'), 'yearly', 0.3),
    ...pair(policyPath('bn', 'cookies'), 'yearly', 0.3),
  ];
}
