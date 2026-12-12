import type { Metadata } from 'next';
import Footer from '../Footer';
import LangSwitch from '../LangSwitch';
import Logo from '../Logo';
import ThemeToggle from '../ThemeToggle';
import { getSettings } from '@/lib/data';
import { publicContacts } from '@/lib/public-contacts';
import { getDict, homePath, type Lang } from '@/lib/i18n';
import { publicSiteUrl } from '@/lib/site-url';
import { getFooterContent } from '@/lib/cms/resolve';
import { publicNav } from '@/lib/cms/nav';
import type { SeoFields } from '@/lib/cms/resolve';

/**
 * GP-04 — the shell every collection and detail page uses.
 *
 * A compact bar rather than the homepage header: the homepage header's menu is a set of
 * anchors into the homepage, and reproducing it here would give a page full of links
 * that scroll nowhere. The logo, the language switch and the theme toggle are what a
 * visitor actually needs from a sub-page, and the real footer closes it.
 *
 * The footer is the published one, so these pages carry the same closing call to action
 * and the same links as the homepage without repeating any of its content.
 */
export default async function PageShell({
  lang,
  children,
}: {
  lang: Lang;
  children: React.ReactNode;
}) {
  const t = getDict(lang);
  const [settings, footer, footerLinks, legalLinks] = await Promise.all([
    getSettings(),
    getFooterContent(lang),
    publicNav('footer', lang),
    publicNav('legal', lang),
  ]);
  const contacts = publicContacts(settings);

  return (
    <div lang={lang}>
      <header className="border-line bg-bg border-b">
        <div className="shell flex h-[4.25rem] items-center justify-between gap-3">
          <a href={homePath(lang)} aria-label={t.nav.home} className="shrink-0">
            <Logo stacked />
          </a>
          <div className="flex items-center gap-2">
            <a href={homePath(lang)} className="text-muted hover:text-heading min-h-11 items-center text-step-sm hidden sm:inline-flex">
              {t.business.pages.home}
            </a>
            <LangSwitch lang={lang} campaign="" label={t.switches.language} />
            <ThemeToggle label={t.switches.theme} />
            <a href={`${homePath(lang)}#inquiry`} className="btn-primary hidden !px-5 !py-2.5 sm:inline-flex">
              {t.nav.ctaShort}
            </a>
          </div>
        </div>
      </header>

      <main className="page-clip">{children}</main>

      <Footer
        lang={lang}
        settings={contacts}
        campaign=""
        content={footer}
        links={footerLinks.map((l) => ({ label: l.label, href: l.href }))}
        legalLinks={legalLinks.map((l) => ({ label: l.label, href: l.href }))}
      />
    </div>
  );
}

/**
 * Metadata for a CMS-backed page.
 *
 * The owner's SEO fields win; where one is empty the record's own title or summary is
 * used, so a page is never published with an empty title. `seo_noindex` is honoured
 * here and in the sitemap, which is the only pair of places a search engine looks.
 */
export function cmsMetadata({
  lang,
  path,
  fallbackTitle,
  fallbackDescription,
  seo,
}: {
  lang: Lang;
  /** The Bangla path, without the /en prefix, e.g. /products/my-product. */
  path: string;
  fallbackTitle: string;
  fallbackDescription?: string;
  seo?: SeoFields;
}): Metadata {
  const origin = publicSiteUrl()?.origin;
  const title = seo?.title?.trim() || fallbackTitle;
  const description = seo?.description?.trim() || fallbackDescription || undefined;
  const bnPath = path;
  const enPath = `/en${path}`;
  const self = lang === 'bn' ? bnPath : enPath;
  const canonical = seo?.canonical?.trim() || self;

  return {
    title: `${title} | Research & Beyond`,
    description,
    robots: seo?.noindex ? { index: false, follow: true } : undefined,
    alternates: origin
      ? {
          canonical,
          languages: { bn: bnPath, en: enPath, 'x-default': bnPath },
        }
      : undefined,
    openGraph: {
      title,
      description,
      type: 'website',
      url: origin ? origin + self : undefined,
      locale: lang === 'bn' ? 'bn_BD' : 'en_US',
      images: seo?.ogMedia?.url
        ? [{ url: origin ? origin + seo.ogMedia.url : seo.ogMedia.url, alt: seo.ogMedia.alt || title }]
        : origin
          ? [{ url: origin + '/brand/og.png', width: 1200, height: 630, alt: 'Research & Beyond' }]
          : undefined,
    },
  };
}
