import { parse, type DefaultTreeAdapterMap as Tree } from 'parse5';
import type { Fetched } from './safe-fetch.js';

export interface Check {
  name: string;
  ok: boolean;
  detail: string;
  weight: number;
}
interface Found {
  tag: string;
  attrs: Record<string, string>;
  /** Text directly inside this element, without the text of its children. */
  text: string;
  inBody: boolean;
}
/** Lists every element in page order. It uses its own stack, so a very deep page can't overflow the server's. */
function elements(html: string): Found[] {
  const out: Found[] = [];
  const todo: { node: Tree['node']; inBody: boolean }[] = [{ node: parse(html), inBody: false }];
  for (let next = todo.pop(); next; next = todo.pop()) {
    const { node } = next;
    if (!('childNodes' in node) || node.nodeName === 'svg') continue;
    const inBody = next.inBody || node.nodeName === 'body';
    if ('tagName' in node)
      out.push({
        tag: node.tagName,
        attrs: Object.fromEntries(node.attrs.map((a) => [a.name, a.value])),
        text: node.childNodes.map((k) => ('value' in k ? k.value : '')).join(''),
        inBody,
      });
    for (let i = node.childNodes.length - 1; i >= 0; i--) todo.push({ node: node.childNodes[i], inBody });
  }
  return out;
}
/** Fifteen on-page checks. Each one says what was found, and how to fix it when it fails. */
export function seoChecks(f: Fetched): { score: number; checks: Check[] } {
  const page = elements(f.body.toString('utf8')),
    url = new URL(f.url),
    all = (tag: string) => page.filter((e) => e.tag === tag),
    meta = (name: string) =>
      all('meta')
        .find((e) => (e.attrs.name ?? e.attrs.property)?.toLowerCase() === name)
        ?.attrs.content?.trim() ?? '',
    link = (rel: string) => all('link').find((e) => e.attrs.rel?.toLowerCase() === rel)?.attrs.href;
  const title = (all('title')[0]?.text ?? '').trim(),
    desc = meta('description'),
    h1 = all('h1').length,
    imgs = all('img'),
    noAlt = imgs.filter((e) => e.attrs.alt === undefined).length,
    lang = all('html')[0]?.attrs.lang,
    canonical = link('canonical'),
    robots = `${meta('robots')} ${f.headers['x-robots-tag'] ?? ''}`;
  let data = 0,
    badData = 0;
  for (const e of all('script').filter((x) => x.attrs.type === 'application/ld+json')) {
    try {
      JSON.parse(e.text);
      data++;
    } catch {
      badData++;
    }
  }
  const levels = page.filter((e) => /^h[1-6]$/.test(e.tag)).map((e) => +e.tag[1]),
    jump = levels.some((l, i) => i > 0 && l - levels[i - 1] > 1);
  const words = page
    .filter((e) => e.inBody && !['script', 'style', 'noscript'].includes(e.tag))
    .map((e) => e.text)
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;
  const c = (name: string, ok: boolean, good: string, bad: string, weight = 1): Check => ({
    name,
    ok,
    detail: ok ? good : bad,
    weight,
  });
  const checks = [
    c(
      'Page answers normally',
      f.status === 200,
      'It returned status 200.',
      `It returned status ${f.status}. Search engines keep pages that return 200.`,
      3,
    ),
    c(
      'Search engines may list it',
      !/noindex/i.test(robots),
      'No noindex rule was found.',
      'A noindex rule keeps this page out of search. Remove it if that is not on purpose.',
      3,
    ),
    c(
      'Title',
      title.length >= 15 && title.length <= 65,
      `“${title}” is ${title.length} characters.`,
      title
        ? `“${title.slice(0, 90)}” is ${title.length} characters. Aim for 15 to 65.`
        : 'There is no title. Add one that says what the page is about.',
      3,
    ),
    c(
      'Meta description',
      desc.length >= 50 && desc.length <= 170,
      `It is ${desc.length} characters.`,
      desc
        ? `It is ${desc.length} characters. Aim for 50 to 170.`
        : 'There is none. Add a one or two sentence summary of the page.',
      2,
    ),
    c(
      'One main heading',
      h1 === 1,
      'There is one H1.',
      h1
        ? `There are ${h1} H1 headings. Keep one for the main topic.`
        : 'There is no H1. Add a main heading.',
      2,
    ),
    c(
      'Heading order',
      !jump && levels.length > 0,
      'Heading levels follow each other.',
      levels.length ? 'A heading level is skipped, such as H2 to H4.' : 'There are no headings.',
    ),
    c(
      'Secure address',
      url.protocol === 'https:',
      'The page uses HTTPS.',
      'The page uses HTTP. Move it to HTTPS.',
      2,
    ),
    c(
      'Works on phones',
      /width\s*=\s*device-width/i.test(meta('viewport')),
      'The viewport is set for phones.',
      'Add <meta name="viewport" content="width=device-width, initial-scale=1">.',
      2,
    ),
    c(
      'Canonical address',
      !!canonical,
      `It points to ${canonical}.`,
      'Add a canonical link so copies of this page count as one.',
    ),
    c('Page language', !!lang, `It is set to “${lang}”.`, 'Add a lang value to the <html> tag.'),
    c(
      'Picture descriptions',
      noAlt === 0,
      imgs.length ? `All ${imgs.length} pictures have an alt value.` : 'There are no pictures to describe.',
      `${noAlt} of ${imgs.length} pictures have no alt text.`,
    ),
    c(
      'Link previews',
      !!meta('og:title') && !!meta('og:image'),
      'A sharing title and picture are set.',
      'Add og:title and og:image so shared links look good.',
    ),
    c(
      'Structured data',
      data > 0 && !badData,
      `${data} block${data > 1 ? 's' : ''} of JSON-LD can be read.`,
      badData ? 'A JSON-LD block has an error in it.' : 'None was found. It can earn richer search results.',
    ),
    c(
      'Enough text',
      words >= 200,
      `There are about ${words} words.`,
      `There are about ${words} words in the HTML. Thin pages rarely rank, and text added later by scripts may be missed.`,
    ),
    c(
      'Quick answer',
      f.firstByteMs < 800,
      `The first byte arrived in ${Math.round(f.firstByteMs)} ms.`,
      `The first byte took ${Math.round(f.firstByteMs)} ms. Aim for less than 800 ms.`,
    ),
  ];
  const total = checks.reduce((a, x) => a + x.weight, 0);
  return {
    score: Math.round((checks.filter((x) => x.ok).reduce((a, x) => a + x.weight, 0) / total) * 100),
    checks,
  };
}
