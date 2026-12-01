export function publicSiteUrl(): URL | undefined {
  try {
    const url = new URL(process.env.SITE_URL ?? '');
    if ((url.protocol === 'https:' || url.protocol === 'http:') &&
        !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash) return url;
  } catch {
    // A production origin is supplied by hosting configuration.
  }
}
