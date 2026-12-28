import { expect, test, type Page } from '@playwright/test';
import { put, samplePdf } from './fixtures';
import { customSlugs } from './custom-slugs';
import { tools } from '../../src/tools/registry';

// Every page must load without errors, show one main heading, and describe itself to search engines.
for (const t of tools)
  test(`page ${t.slug}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/localhost:4000|Failed to load resource/.test(m.text() + m.location().url))
        errors.push(m.text());
    });
    await page.goto(`/tools/${t.slug}`);
    await expect(page.locator('h1')).toHaveText(t.name);
    await expect(page.locator('.work > *').first()).toBeVisible();
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(ld['@graph'].map((g: { '@type': string }) => g['@type'])).toEqual([
      'WebApplication',
      'BreadcrumbList',
      'HowTo',
      'FAQPage',
    ]);
    for (const q of ld['@graph'][3].mainEntity) await expect(page.locator('.faq')).toContainText(q.name);
    expect((await page.title()).length).toBeLessThan(75);
    if (t.runner === 'text' && (await page.getByRole('button', { name: 'Try an example' }).count())) {
      await page.getByRole('button', { name: 'Try an example' }).click();
      await expect(page.getByRole('button', { name: 'Copy' }).first()).toBeEnabled({ timeout: 15_000 });
    }
    if (t.runner === 'custom') expect(customSlugs).toContain(t.slug);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    );
    expect(errors).toEqual([]);
  });
test('sitemap, robots and llms.txt list the site', async ({ request }) => {
  const map = await (await request.get('/sitemap.xml')).text();
  for (const t of tools) expect(map).toContain(`/tools/${t.slug}<`);
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap:');
  expect(await (await request.get('/llms.txt')).text()).toContain('Merge PDF');
});
test('search finds a tool from the keyboard', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  await page.keyboard.type('kg');
  await page
    .getByRole('dialog')
    .getByRole('link', { name: /Weight converter/ })
    .click();
  await expect(page).toHaveURL(/weight-converter/);
});
test('a file dropped on the home page opens in the chosen tool', async ({ page }) => {
  await page.goto('/');
  await page
    .locator('.bar input[type=file]')
    .setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await page.locator('.drop-list').getByRole('link', { name: 'Compress PDF' }).click();
  await expect(page.locator('.files .name')).toHaveText('a.pdf');
});
test('the chosen theme is remembered', async ({ page }) => {
  await page.goto('/');
  const was = await page.locator('html').getAttribute('data-theme');
  await page.getByRole('button', { name: /light and dark/ }).click();
  await page.reload();
  expect(await page.locator('html').getAttribute('data-theme')).not.toBe(was);
});

// Phones: nothing may push a page wider than the screen.
for (const c of [...new Set(tools.map((t) => t.category))])
  test(`phone width: ${c}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 375, height: 700 });
    const wide: string[] = [];
    for (const path of [
      '/',
      '/tools',
      `/category/${c}`,
      ...tools.filter((t) => t.category === c).map((t) => `/tools/${t.slug}`),
    ]) {
      await page.goto(path);
      if (path.startsWith('/tools/')) await expect(page.locator('.work > *').first()).toBeVisible();
      if ((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) > 0) wide.push(path);
    }
    expect(wide).toEqual([]);
  });

test('page buttons stay inside their card on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto('/tools/organize-pdf');
  await page.waitForLoadState('networkidle');
  await put(page, await samplePdf());
  await expect(page.locator('.page')).toHaveCount(3);
  const spill = await page
    .locator('.page')
    .evaluateAll((cards) =>
      cards.map(
        (c) =>
          Math.max(...[...c.querySelectorAll('button')].map((b) => b.getBoundingClientRect().right)) -
          c.getBoundingClientRect().right,
      ),
    );
  for (const s of spill) expect(s).toBeLessThanOrEqual(0);
});

for (const width of [375, 768])
  test(`file rows stay inside the panel at ${width}px, even with a very long name`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.goto('/tools/merge-pdf');
    await page.waitForLoadState('networkidle');
    await put(page, [
      await samplePdf(),
      { ...(await samplePdf('Beta')), name: `${'quarterly report for the board '.repeat(4)}.pdf` },
    ]);
    await expect(page.locator('.files li')).toHaveCount(2);
    const edge = await page.locator('.work').evaluate((e) => e.getBoundingClientRect().right);
    for (const b of await page.locator('.files button').all()) {
      const r = (await b.boundingBox())!;
      expect(r.x + r.width).toBeLessThanOrEqual(edge);
      if (width === 375) expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44);
    }
  });
for (const width of [375, 768, 1024, 1440])
  test(`category names clear the overlaps between panes at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    );
    const hits = await page.locator('.panes').evaluate((nav) => {
      const links = [...nav.querySelectorAll('a')];
      // The box around a slanted pane is wider than the pane, so work out its real edge at the height of the text.
      const edge = (a: Element, y: number, right: boolean) => {
        const r = a.querySelector('i')!.getBoundingClientRect(),
          lean = Math.tan((9 * Math.PI) / 180);
        return right ? r.right - (y - r.top) * lean : r.left + (r.bottom - y) * lean;
      };
      return links.flatMap((a, i) =>
        [...a.querySelectorAll('b, small')].flatMap((t) => {
          const range = document.createRange();
          range.selectNodeContents(t);
          const r = range.getBoundingClientRect(),
            near = (b?: Element) =>
              b && Math.abs(b.getBoundingClientRect().top - a.getBoundingClientRect().top) < 2;
          const [before, after] = [links[i - 1], links[i + 1]];
          return (near(before) && r.left < edge(before, r.top, true)) ||
            (near(after) && r.right > edge(after, r.bottom, false))
            ? [t.textContent]
            : [];
        }),
      );
    });
    expect(hits).toEqual([]);
  });
test('a phone can reach the full list from the header, and jump within it', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'All tools' }).click();
  await expect(page).toHaveURL(/\/tools$/);
  await page
    .getByRole('navigation', { name: 'Kinds of tools' })
    .getByRole('link', { name: /Calculators/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Calculators' })).toBeInViewport();
});

const place = (page: Page, sheet: string) =>
  page.locator(`.light .${sheet}`).evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, right: r.right - innerWidth, bottom: r.bottom - innerHeight };
  });
test('the light follows the page and the pointer, and always covers the screen', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const start = await place(page, 'beams');
  for (const [x, y] of [
    [1, 1],
    [1279, 719],
  ]) {
    await page.mouse.move(x, y);
    await expect.poll(async () => Math.abs((await place(page, 'beams')).x - start.x)).toBeGreaterThan(10);
    for (const s of ['glow', 'beams']) {
      const r = await place(page, s);
      expect(Math.max(r.x, r.y)).toBeLessThanOrEqual(0);
      expect(Math.min(r.right, r.bottom)).toBeGreaterThanOrEqual(0);
    }
  }
  const before = await place(page, 'beams');
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await expect.poll(async () => (await place(page, 'beams')).x).toBeLessThan(before.x - 10);
  for (const s of ['glow', 'beams']) {
    const r = await place(page, s);
    expect(Math.max(r.x, r.y)).toBeLessThanOrEqual(0);
    expect(Math.min(r.right, r.bottom)).toBeGreaterThanOrEqual(0);
  }
});
test('the light stays still for people who ask for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const start = await place(page, 'beams');
  await page.mouse.move(1279, 719);
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(400);
  expect(await place(page, 'beams')).toEqual(start);
});
test('the light stays still on a phone, where moving it would slow scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.light .beams')).toBeHidden();
  const start = await place(page, 'glow');
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(400);
  expect(await place(page, 'glow')).toEqual(start);
});

test('the Nepali font is fetched only when there is Nepali text', async ({ page }) => {
  const fonts: string[] = [];
  page.on('request', (r) => r.resourceType() === 'font' && fonts.push(r.url()));
  await page.goto('/tools/word-counter');
  await page.waitForLoadState('networkidle');
  expect(fonts.filter((f) => f.includes('mona-sans'))).toHaveLength(1);
  expect(fonts.filter((f) => f.includes('devanagari'))).toHaveLength(0);
  await page.locator('textarea').first().fill('नेपालको राजधानी काठमाडौं हो।');
  await expect.poll(() => fonts.filter((f) => f.includes('devanagari')).length).toBe(1);
  expect(fonts.every((f) => new URL(f).origin === new URL(page.url()).origin)).toBe(true);
});
for (const width of [375, 1440])
  test(`the home page keeps its place while the font loads, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const top = () => page.locator('.panes').evaluate((e) => Math.round(e.getBoundingClientRect().top));
    await page.route('**/*.woff2', (r) => r.abort());
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const before = await top();
    await page.unroute('**/*.woff2');
    await page.reload();
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.fonts.check("16px 'Mona Sans Variable'", 'a'))).toBe(true);
    expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(1);
  });
test('a translation is marked with its language', async ({ page }) => {
  await page.route('**/v1/ai/translate', (r) =>
    r.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      contentType: 'application/x-ndjson',
      body: '{"text":"# नमस्ते ५८"}\n{"done":true}\n',
    }),
  );
  await page.goto('/tools/translate-pdf');
  await page.locator('textarea').first().fill('Hello 58');
  await page.getByRole('button', { name: /^Translate/ }).click();
  const out = page.locator('.out');
  await expect(out).toHaveAttribute('lang', 'ne');
  await expect(out.getByRole('heading', { name: 'नमस्ते ५८' })).toHaveCSS('letter-spacing', /^(0px|normal)$/);
});
test('every kind of page has a share picture of the right size', async ({ page, request }) => {
  const seen = new Set<string>();
  for (const path of ['/', '/tools', '/about', '/category/pdf', '/tools/merge-pdf', '/tools/pdf-to-word']) {
    await page.goto(path);
    const url = await page.locator('meta[property="og:image"]').first().getAttribute('content');
    const res = await request.get(new URL(url!).pathname + new URL(url!).search),
      png = await res.body();
    expect(res.headers()['content-type'], path).toBe('image/png');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], path).toEqual([1200, 630]);
    // Some chat apps skip pictures over 300 kB.
    expect(png.length, path).toBeLessThan(300_000);
    seen.add(png.toString('base64'));
  }
  // The home page, "All tools" and "About" share one. The others have their own.
  expect(seen.size).toBe(4);
});
test('a missing page says so and offers a way on', async ({ page }) => {
  const res = await page.goto('/no-such-page');
  expect(res!.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('That page is not here');
  await expect(page.locator('main .art')).toBeVisible();
  await page.locator('main').getByRole('link', { name: 'all tools' }).click();
  await expect(page).toHaveURL(/\/tools$/);
});
test('a search with no match says so', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.getByRole('searchbox', { name: 'Search all tools' }).fill('zzqq');
  await expect(page.locator('.drop-list')).toContainText('No tool matches that');
  await expect(page.locator('.drop-list .art')).toBeVisible();
});
