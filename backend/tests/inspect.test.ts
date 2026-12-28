import { expect, it } from 'vitest';
import { seoChecks } from '../src/lib/inspect.js';
import type { Fetched } from '../src/lib/safe-fetch.js';

const check = (html: string) => {
  const r = seoChecks({
    url: 'https://example.org/',
    status: 200,
    headers: {},
    body: Buffer.from(html),
    firstByteMs: 100,
  } as unknown as Fetched);
  return { score: r.score, failed: r.checks.filter((c) => !c.ok).map((c) => c.name) };
};
const good = `<!doctype html><html lang="en"><head><title>Fresh tea, sent weekly</title>
<META NAME="Description" content="${'Fresh tea from small farms. '.repeat(3)}"><meta name="viewport" content="width=device-width">
<link rel="canonical" href="https://example.org/"><meta property="og:title" content="Tea"><meta property="og:image" content="/a.png">
<script type="application/ld+json">{"@type":"Thing"}</script></head>
<body><h1>Tea</h1><h2>Green</h2><img src="a.png" alt=""><p>${'word '.repeat(220)}</p><svg><title>icon</title></svg></body></html>`;

it('gives a good page full marks', () => expect(check(good)).toEqual({ score: 100, failed: [] }));
it('finds each fault', () => {
  expect(check(good.replace('alt=""', '')).failed).toEqual(['Picture descriptions']);
  expect(check(good.replace('h2', 'h4').replace('/h2', '/h4')).failed).toEqual(['Heading order']);
  expect(check(good.replace('{"@type"', '{@type"')).failed).toEqual(['Structured data']);
  expect(check(good.replace('</head>', '<meta name="robots" content="noindex"></head>')).failed).toEqual([
    'Search engines may list it',
  ]);
  expect(
    check(good.replace(/word /g, '').replace('</body>', `<script>${'word '.repeat(300)}</script></body>`))
      .failed,
  ).toEqual(['Enough text']);
});
it('survives a very deep page', () => expect(check('<div>'.repeat(20_000)).failed).toContain('Title'));
