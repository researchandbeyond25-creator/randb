import type { Metadata } from 'next';
import { getLandingData } from '@/lib/data';
import { defaultBusinessContent } from '@/lib/content/defaults';
import { getDict, homePath, type Lang } from '@/lib/i18n';
import { publicSiteUrl } from '@/lib/site-url';
import { getBusinessContent, getFooterContent, getHeroContent, type ReadMode } from '@/lib/cms/resolve';
import { getDraftSections, getPublishedSections } from '@/lib/cms/page';
import { publicNav } from '@/lib/cms/nav';
import type { Conversion } from '@/lib/crm/capture';
import LandingView from './LandingView';

/** Page title, description and the "this page also exists in …" links for search engines. */
export function landingMetadata(lang: Lang): Metadata {
  const t = getDict(lang).meta;
  const origin = publicSiteUrl()?.origin;
  return {
    title: t.title,
    description: t.description,
    alternates: origin ? {
      canonical: homePath(lang),
      languages: { bn: homePath('bn'), en: homePath('en'), 'x-default': homePath('bn') },
    } : undefined,
    openGraph: {
      title: 'Research & Beyond',
      description: t.ogDescription,
      type: 'website',
      url: origin ? origin + homePath(lang) : undefined,
      locale: lang === 'bn' ? 'bn_BD' : 'en_US',
      images: origin ? [{ url: origin + '/brand/og.png', width: 1200, height: 630, alt: 'Research & Beyond' }] : undefined,
    },
  };
}

/**
 * Loads one language's content and renders the page. Used by / (Bangla), /en (English)
 * and — with `mode: 'draft'` — the admin-only Page Builder preview.
 *
 * GP-04: the homepage now renders published CMS content. Where the owner has published
 * nothing, each part falls back on its own:
 *
 *   business records   an unpublished collection is empty, so its section stays hidden
 *   capabilities       the approved three-pillar positioning ships with the site
 *   page layout        the section registry's default order and visibility
 *   hero / footer      the built-in wording
 *   navigation         the built-in menu
 *
 * So a site with an empty CMS reads exactly as it did before this batch, and each
 * section switches over to owner content the moment that content is published. Nothing
 * requires a code change or a redeploy.
 *
 * `mode` is the only way a draft is ever read, and the single caller that passes
 * 'draft' is the authenticated preview route.
 */
export default async function LandingPage({
  lang,
  campaign,
  mode = 'published',
  conversion,
}: {
  lang: Lang;
  campaign: string;
  mode?: ReadMode;
  /**
   * GP-05: what the visitor came to do, and about which record. Resolved by the route
   * before it gets here; omitted, the form opens as a general consultation.
   */
  conversion?: Conversion;
}) {
  const [data, published, hero, footer, sectionRows, headerLinks, footerLinks, legalLinks] = await Promise.all([
    getLandingData(lang),
    getBusinessContent(lang, mode),
    getHeroContent(lang, mode),
    getFooterContent(lang, mode),
    mode === 'draft' ? getDraftSections() : getPublishedSections(),
    publicNav('header', lang),
    publicNav('footer', lang),
    publicNav('legal', lang),
  ]);

  // The approved pillars are product copy, not owner content, so they stand in until
  // the owner publishes capability records of their own.
  const fallback = defaultBusinessContent(lang);
  const business = {
    ...published,
    capabilities: published.capabilities.length ? published.capabilities : fallback.capabilities,
  };

  return (
    <LandingView
      lang={lang}
      data={data}
      campaign={campaign}
      conversion={conversion}
      business={business}
      sectionRows={sectionRows}
      hero={hero}
      chrome={{
        headerLinks: headerLinks.map((l) => ({ label: l.label, href: l.href })),
        footerLinks: footerLinks.map((l) => ({ label: l.label, href: l.href })),
        legalLinks: legalLinks.map((l) => ({ label: l.label, href: l.href })),
        footer,
      }}
    />
  );
}

