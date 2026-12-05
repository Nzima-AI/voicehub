import type { MetadataRoute } from 'next';
import { ARTICLES } from './(site)/docs/content';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://voicehub-nu.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ['', '/docs', '/privacy', '/terms', '/signup', '/signin', ...ARTICLES.map((a) => `/docs/${a.slug}`)];
  return pages.map((path) => ({ url: `${APP_URL}${path}`, changeFrequency: path.startsWith('/docs') ? 'weekly' : 'monthly' }));
}
