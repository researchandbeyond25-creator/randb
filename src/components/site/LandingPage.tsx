import type { Metadata } from 'next';
import { getLandingData } from '@/lib/data';
import { getDict, homePath, type Lang } from '@/lib/i18n';
import { publicSiteUrl } from '@/lib/site-url';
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

/** Loads the content for one language from the database and renders the page. Used by / (Bangla) and /en (English). */
export default async function LandingPage({ lang, campaign }: { lang: Lang; campaign: string }) {
  const data = await getLandingData(lang);
  return <LandingView lang={lang} data={data} campaign={campaign} />;
}
