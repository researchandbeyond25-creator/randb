import type { MetadataRoute } from 'next';
import { publicSiteUrl } from '@/lib/site-url';

// SITE_URL is supplied by the host at runtime, not at build time. These metadata routes
// are cached by default, which would bake in an empty origin, so they opt out.
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const site = publicSiteUrl();
  return {
    rules: { userAgent: '*', disallow: ['/admin', '/api'] },
    sitemap: site ? new URL('/sitemap.xml', site).href : undefined,
  };
}
