import { NextResponse, type NextRequest } from 'next/server';

/**
 * GP-07.5 — the request-time security headers.
 *
 * This is Next 16's `proxy` file convention (the former `middleware`). It exists for one
 * job that cannot be done from `next.config.mjs`: a Content-Security-Policy with a
 * per-request nonce.
 *
 * ## Why a nonce, given the cost
 *
 * Before GP-07 the policy carried `frame-ancestors`, `object-src` and `base-uri` and said
 * nothing about scripts, which means script injection was governed by nothing. The two
 * ways to fix that are a nonce or `'unsafe-inline'`, and `'unsafe-inline'` would make the
 * directive decorative — it permits exactly the injection the directive exists to stop.
 * Next emits an inline bootstrap script on every page, so hashes alone cannot cover it.
 *
 * The cost is real and is accepted deliberately: a nonce can only be applied while
 * rendering a request, so every page carrying one must be dynamically rendered. This site
 * already renders every content page dynamically because every page reads the CMS; the six
 * legal pages were switched to dynamic rendering for this, which is noted where they
 * declare it.
 *
 * ## `strict-dynamic` and the consent-gated tag runtime
 *
 * GP-06's runtime loads a vendor library by creating a `<script>` element from a client
 * bundle, and only after the visitor has permitted that category. `'strict-dynamic'` is
 * what makes that still work under a strict policy: a script trusted by its nonce may load
 * further scripts, while an injected `<script>` in the document cannot run. No vendor host
 * is allow-listed for `script-src`, because under `'strict-dynamic'` a host list is ignored
 * — the trust comes from the loader, not from the hostname.
 *
 * `connect-src` and `img-src` do name the vendor origins, because those are not covered by
 * `'strict-dynamic'`. Listing them does not enable anything on its own: nothing contacts
 * them until a script runs, and no script runs until consent exists. They are listed
 * unconditionally rather than per-integration because this file cannot read the database
 * — the proxy runtime has no database access, by design.
 *
 * ## `'unsafe-inline'` for styles, and not for scripts
 *
 * `style-src` carries `'unsafe-inline'`. The admin design system sets `style` *attributes*
 * throughout (`style={{ borderColor: 'var(--rb-ad-line)' }}`), and a nonce cannot apply to
 * an attribute — CSP has no mechanism for it. A style attribute cannot execute script. The
 * script directives carry no `'unsafe-inline'` and no `'unsafe-eval'` outside development,
 * where React needs `eval` to rebuild server stacks.
 */

/** Hosts the GP-06 destinations contact once a visitor has permitted their category. */
const VENDOR_ORIGINS = [
  'https://www.googletagmanager.com',
  'https://www.google-analytics.com',
  'https://www.googleadservices.com',
  'https://connect.facebook.net',
  'https://www.facebook.com',
];

function policy(nonce: string, isDev: boolean): string {
  const directives = [
    `default-src 'self'`,
    // 'strict-dynamic' carries the trust to scripts loaded by trusted scripts; the two
    // host-less keywords are what the consent-gated loader depends on.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // See the note above: this covers style attributes, which no nonce can reach.
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: ${VENDOR_ORIGINS.join(' ')}`,
    `font-src 'self' data:`,
    // `ws:` is the dev server's hot-reload socket and is not present in production.
    `connect-src 'self' ${VENDOR_ORIGINS.join(' ')}${isDev ? ' ws: wss:' : ''}`,
    // No third-party frame is embedded, and nothing may embed this site but itself.
    `frame-src 'self'`,
    `frame-ancestors 'self'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    // A form on this site posts to this site. This is the open-redirect and
    // credential-exfiltration guard that `form-action` exists for.
    `form-action 'self'`,
    `manifest-src 'self'`,
    `worker-src 'self' blob:`,
  ];
  if (!isDev) directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}

export function proxy(request: NextRequest) {
  const isDev = process.env.NODE_ENV === 'development';
  const nonce = crypto.randomUUID().replace(/-/g, '');
  const csp = policy(nonce, isDev);

  // The nonce travels to the renderer on the request headers: Next parses the CSP header
  // of the *request* to find it, and `headers()` in a server component reads `x-nonce` for
  // the one inline script this application writes itself (the pre-paint theme script).
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  // The path, for the not-found boundary: a server component is given no URL, and the
  // redirect registry is resolved there because this runtime has no database access.
  requestHeaders.set('x-pathname', request.nextUrl.pathname);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Static assets and image optimisation output need no policy, and excluding
      // prefetches keeps a navigation from paying for a header it will not use.
      source: '/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|robots.txt|sitemap.xml).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
