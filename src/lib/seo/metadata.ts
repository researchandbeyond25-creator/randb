import type { Metadata } from 'next';
import { publicSiteUrl } from '../site-url';
import type { Lang } from '../i18n';
import { resolveSeo, type EntitySeoInput, type ResolvedSeo } from './resolve';

/**
 * GP-07.2 — the resolved metadata, as Next's `Metadata` object.
 *
 * `cmsMetadata()` in the page shell remains the entry point every entity page already
 * calls; it now delegates here, so there is one hierarchy rather than two. This module adds
 * what that one could not express: the site-wide defaults, the per-route overrides, the
 * `nofollow` switch, and Open Graph values that can differ from the page title.
 *
 * `alternates.languages` always carries `bn`, `en` and `x-default`, with `x-default`
 * pointing at the Bangla page. That is a statement about this business: Bangla is the
 * primary language, and a visitor whose language nobody can determine should land there.
 */

/** Both language forms of one Bangla path. */
export function languagePaths(bnPath: string): { bn: string; en: string } {
  return { bn: bnPath, en: bnPath === '/' ? '/en' : `/en${bnPath}` };
}

export function metadataFrom(resolved: ResolvedSeo, lang: Lang, bnPath: string): Metadata {
  const origin = publicSiteUrl()?.origin;
  const paths = languagePaths(bnPath);
  const self = lang === 'bn' ? paths.bn : paths.en;

  return {
    title: resolved.fullTitle,
    description: resolved.description || undefined,
    // Only stated when it is a restriction. Saying "index, follow" tells a crawler nothing
    // it would not have assumed, and an absent directive is the honest default.
    robots:
      resolved.noindex || resolved.nofollow
        ? { index: !resolved.noindex, follow: !resolved.nofollow }
        : undefined,
    alternates: origin
      ? {
          canonical: resolved.canonicalPath,
          languages: { bn: paths.bn, en: paths.en, 'x-default': paths.bn },
        }
      : undefined,
    openGraph: {
      title: resolved.ogTitle,
      description: resolved.ogDescription || undefined,
      type: 'website',
      url: origin ? origin + self : undefined,
      locale: lang === 'bn' ? 'bn_BD' : 'en_US',
      siteName: undefined,
      images: resolved.ogImagePath
        ? [
            {
              url: origin ? origin + resolved.ogImagePath : resolved.ogImagePath,
              alt: resolved.ogImageAlt,
            },
          ]
        : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: resolved.ogTitle,
      description: resolved.ogDescription || undefined,
    },
  };
}

/** The one call a page makes: resolve, then shape. */
export async function pageMetadata(input: {
  lang: Lang;
  /** The Bangla path, without the `/en` prefix. */
  path: string;
  fallbackTitle: string;
  fallbackDescription?: string;
  entity?: EntitySeoInput;
}): Promise<Metadata> {
  const resolved = await resolveSeo(input);
  return metadataFrom(resolved, input.lang, input.path);
}
