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
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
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
