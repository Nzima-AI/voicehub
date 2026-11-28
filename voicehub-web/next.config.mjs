/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: { allowedOrigins: ['*'] },
  },
  // The marketing page is a static page built with the design kit in
  // public/landing (its own CSS and scripts, kept away from the app's Tailwind).
  async rewrites() {
    return { beforeFiles: [{ source: '/', destination: '/landing/index.html' }] };
  },
};

export default nextConfig;
