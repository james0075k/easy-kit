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
