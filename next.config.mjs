/** @type {import('next').NextConfig} */
const nextConfig = {
  // pg and nodemailer are Node-only libraries; keep them out of the bundler.
  serverExternalPackages: ['pg', 'nodemailer'],
  poweredByHeader: false,
  // The dev server allows `localhost` and the hostname it was started with; any other
  // hostname is refused for `/_next/*` dev assets and endpoints. Reaching the dev server
  // as `127.0.0.1` therefore broke the HMR WebSocket handshake, and because Turbopack
  // bootstraps the client runtime over that connection, React never hydrated: every
  // client component was inert, so the delete confirmation dialog never opened. The
  // button still took focus, which is why it read as a styling bug. Loopback is the same
  // machine, and this key has no effect on a production build.
  allowedDevOrigins: ['127.0.0.1'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // The Content-Security-Policy is NOT set here. It carries a per-request nonce
          // and is written by `src/proxy.ts`; a static value here would be sent alongside
          // it and the browser would enforce both, with the stricter one winning — which
          // is how a second, well-meaning policy silently breaks the first.
          //
          // Permissions-Policy denies the capabilities this site never uses. Written as a
          // deny list of what browsers actually gate, rather than an exhaustive list of
          // every proposed feature, which goes stale and reads as thoroughness.
          {
            key: 'Permissions-Policy',
            value:
              'camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), interest-cohort=(), browsing-topics=()',
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Superseded by frame-ancestors for modern browsers; kept for the ones that
          // honour only this.
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          // `require-corp` would block the consent-gated vendor scripts, which are
          // cross-origin by nature; `same-origin` on the opener is the part that matters
          // for an admin session and costs nothing.
          { key: 'X-DNS-Prefetch-Control', value: 'off' },
          // HSTS is sent only in production: on http://127.0.0.1 a browser that honours it
          // would refuse the local site thereafter. Two years, with subdomains, and
          // preload left off until the owner decides to submit the domain.
          ...(process.env.NODE_ENV === 'production'
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]
            : []),
        ],
      },
      {
        source: '/admin/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
    ];
  },
};

export default nextConfig;
