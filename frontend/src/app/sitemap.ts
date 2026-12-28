import type { MetadataRoute } from 'next';
import { site } from '@/site.config';
import { categories, tools } from '@/tools/registry';
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    '',
    '/tools',
    ...categories.map((c) => `/category/${c.id}`),
    ...tools.map((t) => `/tools/${t.slug}`),
    '/about',
    '/privacy',
    '/contact',
  ].map((p) => ({ url: site.url + p }));
}
