import type { MetadataRoute } from 'next';
import { policyPath } from '@/components/site/PolicyPage';
import { publicSiteUrl } from '@/lib/site-url';

// SITE_URL is supplied by the host at runtime, not at build time. These metadata routes
// are cached by default, which would bake in an empty origin, so they opt out.
export const dynamic = 'force-dynamic';

// Tells search engines about both language versions of every public page (served at /sitemap.xml).
export default function sitemap(): MetadataRoute.Sitemap {
  const base = publicSiteUrl()?.origin;
  if (!base) return [];
  const languages = { bn: `${base}/`, en: `${base}/en` };
  const policy = (p: 'privacy' | 'terms'): MetadataRoute.Sitemap => {
    const alternates = { languages: { bn: base + policyPath('bn', p), en: base + policyPath('en', p) } };
    return [
      { url: base + policyPath('bn', p), changeFrequency: 'yearly', priority: 0.3, alternates },
      { url: base + policyPath('en', p), changeFrequency: 'yearly', priority: 0.3, alternates },
    ];
  };
  return [
    { url: `${base}/`, changeFrequency: 'monthly', priority: 1, alternates: { languages } },
    { url: `${base}/en`, changeFrequency: 'monthly', priority: 0.9, alternates: { languages } },
    ...policy('privacy'),
    ...policy('terms'),
  ];
}
