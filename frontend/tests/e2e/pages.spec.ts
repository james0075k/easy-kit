import { expect, test } from '@playwright/test';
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
