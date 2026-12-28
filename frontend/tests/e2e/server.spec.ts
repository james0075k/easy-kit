import { expect, test } from '@playwright/test';
import { put, readPdf, ready, samplePdf, saveFile } from './fixtures';
// These need the backend. They are skipped when it is not running.
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
test.beforeEach(async ({ request }) => {
  test.skip(
    !(await request.get(`${api}/health`).then(
      (r) => r.ok(),
      () => false,
    )),
    'The backend is not running.',
  );
});
test('Word to PDF', async ({ page }) => {
  await page.goto('/tools/word-to-pdf');
  await put(page, {
    name: 'note.rtf',
    mimeType: 'application/rtf',
    buffer: Buffer.from('{\\rtf1\\ansi Hello from Word\\par}'),
  });
  await page.getByRole('button', { name: 'Convert to PDF' }).click();
  await ready(page);
  const f = await saveFile(page);
  expect(f.name).toBe('note.pdf');
  expect((await readPdf(f.data)).pages[0]).toContain('Hello from Word');
});
test('repair', async ({ page }) => {
  await page.goto('/tools/repair-pdf');
  const p = await samplePdf();
  await put(page, { ...p, buffer: p.buffer.subarray(0, p.buffer.length - 120) });
  await page.getByRole('button', { name: 'Repair PDF' }).click();
  await ready(page);
  expect((await readPdf((await saveFile(page)).data)).pages[0]).toContain('Alpha');
});
test('my IP', async ({ page }) => {
  await page.goto('/tools/what-is-my-ip');
  await expect(page.locator('.answers dd').first()).toHaveText(/^[\d.:a-f]+$/);
});
test('a private address is refused with a clear message', async ({ page }) => {
  await page.goto('/tools/website-status-checker');
  await page.getByLabel('Web address').fill('http://192.168.1.1');
  await page.getByRole('button', { name: 'Check website' }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('private network');
});
