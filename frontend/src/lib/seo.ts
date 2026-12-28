import type { Metadata } from 'next';
import { faqs, steps } from '../tools/content';
import { getCategory } from '../tools/registry';
import type { Tool } from '../tools/types';
import { site } from '../site.config';

/** Set `ownPicture` when the page has an opengraph-image file. A picture named here would replace it. */
export function pageMeta(title: string, description: string, path: string, ownPicture = false): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      type: 'website',
      siteName: site.name,
      ...(ownPicture
        ? {}
        : { images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: site.name }] }),
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}
export const toolTitle = (t: Tool) =>
  /online|free/i.test(t.name)
    ? t.name
    : `${t.name}, free online${t.runsOn === 'browser' && ['pdf', 'image'].includes(t.category) ? ' and private' : ''}`;
const crumbs = (items: [string, string][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name,
    item: site.url + path,
  })),
});

/** Everything here also appears as visible text on the page, which is what search engines require. */
export function toolGraph(t: Tool) {
  const c = getCategory(t.category)!,
    url = `${site.url}/tools/${t.slug}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        '@id': `${url}#app`,
        name: t.name,
        url,
        description: t.description,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any',
        browserRequirements: 'A current web browser',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        publisher: { '@id': `${site.url}/#org` },
      },
      crumbs([
        ['Home', '/'],
        [c.name, `/category/${c.id}`],
        [t.name, `/tools/${t.slug}`],
      ]),
      {
        '@type': 'HowTo',
        name: `How to use ${t.name}`,
        step: steps(t).map((text, i) => ({ '@type': 'HowToStep', position: i + 1, text })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqs(t).map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  };
}
export const siteGraph = () => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${site.url}/#org`,
      name: site.name,
      url: site.url,
      logo: `${site.url}/icon.svg`,
    },
    {
      '@type': 'WebSite',
      '@id': `${site.url}/#site`,
      name: site.name,
      url: site.url,
      description: site.description,
      publisher: { '@id': `${site.url}/#org` },
    },
  ],
});
export const listGraph = (name: string, path: string, list: Tool[]) => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'CollectionPage',
      name,
      url: site.url + path,
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: list.length,
        itemListElement: list.map((t, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: t.name,
          url: `${site.url}/tools/${t.slug}`,
        })),
      },
    },
    crumbs([
      ['Home', '/'],
      [name, path],
    ]),
  ],
});
