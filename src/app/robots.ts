import type { MetadataRoute } from 'next';
import { publicSiteUrl } from '@/lib/site-url';

// SITE_URL is supplied by the host at runtime, not at build time. These metadata routes
// are cached by default, which would bake in an empty origin, so they opt out.
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const site = publicSiteUrl();
  return {
    // /dev holds the development-only showcase preview, which 404s in production.
    // It is listed anyway so the synthetic content can never be crawled from a
    // non-production deployment either.
    rules: { userAgent: '*', disallow: ['/admin', '/api', '/dev'] },
    sitemap: site ? new URL('/sitemap.xml', site).href : undefined,
  };
}
