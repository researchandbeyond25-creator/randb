import type { Metadata } from 'next';
import Footer from '../Footer';
import LangSwitch from '../LangSwitch';
import Logo from '../Logo';
import ThemeToggle from '../ThemeToggle';
import { getSettings } from '@/lib/data';
import { publicContacts } from '@/lib/public-contacts';
import { getDict, homePath, type Lang } from '@/lib/i18n';
import { getFooterContent } from '@/lib/cms/resolve';
import { publicNav } from '@/lib/cms/nav';
import type { SeoFields } from '@/lib/cms/resolve';
import { pageMetadata } from '@/lib/seo/metadata';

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
 * GP-07.2 moved the decision itself into `src/lib/seo` so that the homepage, the collection
 * indexes and the legal pages are governed by the same hierarchy as an entity page, and so
 * that the admin preview reads the resolver rather than reimplementing it. This function is
 * the bridge: every page already calls it, and it now passes the record's own fields in as
 * the highest-priority layer.
 *
 * It became async in the process. That is unavoidable — site defaults and per-route
 * overrides live in the database — and it is why each caller's `generateMetadata` now
 * returns a promise.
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
}): Promise<Metadata> {
  return pageMetadata({
    lang,
    path,
    fallbackTitle,
    fallbackDescription,
    entity: seo
      ? {
          title: seo.title,
          description: seo.description,
          canonical: seo.canonical,
          noindex: seo.noindex,
          nofollow: seo.nofollow,
          ogTitle: seo.ogTitle,
          ogDescription: seo.ogDescription,
          ogMediaUrl: seo.ogMedia?.url ?? null,
          ogMediaAlt: seo.ogMedia?.alt ?? null,
        }
      : undefined,
  });
}
