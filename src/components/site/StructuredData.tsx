import { headers } from 'next/headers';
import { mediaUrl } from '@/lib/cms/media';
import { getDict, type Lang } from '@/lib/i18n';
import { publicSiteUrl } from '@/lib/site-url';
import { seoDefaults } from '@/lib/seo/resolve';
import { breadcrumbLd, jsonLdScript, organizationLd, serviceLd, webSiteLd, type JsonLd } from '@/lib/seo/structured-data';

/**
 * GP-07.2 — where structured data is actually emitted.
 *
 * One component, so there is one place that writes a `<script type="application/ld+json">`
 * and one place that gets the escaping right. The serialisation itself lives in
 * `lib/seo/structured-data`, which this only renders.
 *
 * The nonce is read from the request headers, where the proxy put it. Without it the CSP
 * would reject the block — correctly, since a script element with no nonce is exactly what
 * the policy exists to stop.
 *
 * Nothing here promises a rich result. Valid structured data is a description of the page,
 * and whether a search engine shows anything for it is that search engine's decision.
 */
export default async function StructuredData({ documents }: { documents: (JsonLd | null)[] }) {
  const json = jsonLdScript(documents);
  if (!json) return null;
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: json }} />;
}

/**
 * The site-wide pair: who runs this site, and what the site is.
 *
 * Emitted once in the public layout rather than per page, because repeating an identical
 * Organization block on every page tells a consumer nothing it did not already have.
 */
export async function SiteStructuredData({ lang }: { lang: Lang }) {
  const origin = publicSiteUrl()?.origin;
  if (!origin) return null;
  const defaults = await seoDefaults(lang);
  const logo = defaults.ogMediaId ? mediaUrl(defaults.ogMediaId) : null;
  return <StructuredData documents={[organizationLd(defaults, origin, logo), webSiteLd(defaults, origin)]} />;
}

/**
 * The trail to a detail page.
 *
 * Two entries at minimum, enforced by `breadcrumbLd`: a breadcrumb list of one is the page
 * itself and carries no information.
 */
export async function BreadcrumbStructuredData({ trail }: { trail: { name: string; path: string }[] }) {
  const origin = publicSiteUrl()?.origin;
  if (!origin) return null;
  return <StructuredData documents={[breadcrumbLd(origin, trail)]} />;
}

/** A service page's own description of the service, alongside its breadcrumb trail. */
export async function ServiceStructuredData({
  lang,
  name,
  description,
  path,
  imagePath,
  trail,
}: {
  lang: Lang;
  name: string;
  description?: string;
  path: string;
  imagePath?: string | null;
  trail: { name: string; path: string }[];
}) {
  const origin = publicSiteUrl()?.origin;
  if (!origin) return null;
  const defaults = await seoDefaults(lang);
  // The URL must be the page the visitor is on. Callers pass the Bangla path, which is the
  // key everything else in the SEO layer is written against, so the language prefix is
  // applied here rather than in eight pages.
  const localised = lang === 'en' && !path.startsWith('/en') ? `/en${path}` : path;
  return (
    <StructuredData
      documents={[
        serviceLd({ defaults, origin, name, description, path: localised, imagePath }),
        breadcrumbLd(origin, trail),
      ]}
    />
  );
}

/**
 * The trail for a detail page, using the site's own navigation wording.
 *
 * The labels come from the existing dictionary rather than new strings: a breadcrumb that
 * reads differently from the link a visitor followed is a second name for the same page.
 */
export function detailTrail(
  lang: Lang,
  segment: 'services' | 'products' | 'projects' | 'case-studies',
  name: string,
  slug: string,
): { name: string; path: string }[] {
  const t = getDict(lang).business;
  const prefix = lang === 'en' ? '/en' : '';
  const collection = {
    services: t.pages.services.title,
    products: t.products.title,
    projects: t.projects.title,
    'case-studies': t.caseStudies.title,
  }[segment];
  return [
    // `/en` has no trailing slash and `/` is nothing but one: writing `${prefix}/` would
    // produce `/en/`, a second address for the English homepage.
    { name: t.pages.home, path: prefix || '/' },
    { name: collection, path: `${prefix}/${segment}` },
    { name, path: `${prefix}/${segment}/${slug}` },
  ];
}
