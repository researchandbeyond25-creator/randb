import type { MetadataRoute } from 'next';
import { publicSiteUrl } from '@/lib/site-url';

// Tells search engines about both language versions of the page (served at /sitemap.xml).
export default function sitemap(): MetadataRoute.Sitemap {
  const base = publicSiteUrl()?.origin;
  if (!base) return [];
  const languages = { bn: `${base}/`, en: `${base}/en` };
  return [
    { url: `${base}/`, changeFrequency: 'monthly', priority: 1, alternates: { languages } },
    { url: `${base}/en`, changeFrequency: 'monthly', priority: 0.9, alternates: { languages } },
  ];
}
