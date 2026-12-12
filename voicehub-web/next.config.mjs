/** @type {import('next').NextConfig} */

// Sent with every response. The widget is a script tag on customers' sites,
// not an iframe, so pages can refuse to be framed.
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

const nextConfig = {
  // Server actions keep Next's default origin check (same origin only), which
  // is what stops another site from posting forms into a signed-in session.
  poweredByHeader: false,
  // The marketing page is a static page built with the design kit in
  // public/landing (its own CSS and scripts, kept away from the app's Tailwind).
  async rewrites() {
    return { beforeFiles: [{ source: '/', destination: '/landing/index.html' }] };
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      ...['/widget/voice', '/dashboard/agents/:agentId/preview'].map((source) => ({
        source,
        headers: [{ key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=()' }],
      })),
      // Signed-in pages and the API never belong in search results.
      { source: '/dashboard/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/api/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
};

export default nextConfig;
