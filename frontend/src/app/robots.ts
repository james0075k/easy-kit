import type { MetadataRoute } from 'next';
import { site } from '@/site.config';
/** Every crawler is welcome, AI ones included. To opt out of one, add a rule such as { userAgent: 'GPTBot', disallow: '/' }. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: `${site.url}/sitemap.xml` };
}
