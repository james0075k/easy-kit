import { expect, test, type Page } from '@playwright/test';
import { photo, put, readPdf, ready, samplePdf, saveFile, type Up } from './fixtures';

const open = async (page: Page, slug: string) => {
  await page.goto(`/tools/${slug}`);
  await page.waitForLoadState('networkidle');
};
/** Drags files from outside the browser over an element, and lets go unless told not to. */
const drag = (page: Page, selector: string, files: Up[], letGo = true) =>
  page.locator(selector).evaluate(
    (el, { files, letGo }) => {
      const dataTransfer = new DataTransfer();
      for (const f of files)
        dataTransfer.items.add(
          new File([Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], f.name, { type: f.mimeType }),
        );
      const send = (type: string) =>
        el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }));
      const over = !send('dragover');
      return letGo ? !send('drop') : over;
    },
    { files: files.map((f) => ({ ...f, data: f.buffer.toString('base64'), buffer: undefined })), letGo },
  );
const names = (page: Page) => page.locator('.files .name').allTextContents();
const text: Up = { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') };

test('a file can be dropped anywhere on the page', async ({ page }) => {
  await open(page, 'merge-pdf');
  await drag(page, 'h1', [await samplePdf()], false);
  await expect(page.locator('.drop')).toHaveClass(/over/);
  await expect(page.locator('.drop')).toContainText('Drop anywhere');
  await drag(page, 'h1', [await samplePdf('Alpha'), await samplePdf('Beta')]);
  expect(await names(page)).toEqual(['Alpha.pdf', 'Beta.pdf']);
  await expect(page.locator('.drop')).not.toHaveClass(/over/);
});
test('a stray drop never makes the browser leave the page', async ({ page }) => {
  for (const path of ['/about', '/tools/loan-calculator']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    expect(await drag(page, 'h1', [text]), 'the drop was stopped').toBe(true);
  }
});
test('a file dropped anywhere on the home page brings up its tools', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await drag(page, 'h1', [await samplePdf('Alpha'), await samplePdf('Beta')]);
  const list = page.locator('.drop-list');
  await expect(list).toContainText('2 files');
  await expect(list.getByRole('link', { name: 'Merge PDF' })).toBeVisible();
  // This one takes a single file, so it would lose the second.
  await expect(list.getByRole('link', { name: 'Split PDF' })).toHaveCount(0);
});
test('a wrong file is refused at once, and says what fits', async ({ page }) => {
  await open(page, 'merge-pdf');
  await drag(page, '.drop', [text, await samplePdf()]);
  await expect(page.locator('main').getByRole('alert')).toHaveText(
    '“notes.txt” can’t be used here. This tool takes PDF files. The rest were added.',
  );
  expect(await names(page)).toEqual(['Alpha.pdf']);
  await open(page, 'split-pdf');
  await drag(page, '.drop', [await samplePdf('A'), await samplePdf('B')]);
  await expect(page.locator('main').getByRole('alert')).toHaveText('This tool works on one PDF at a time.');
});
test('files are put in order by keyboard, and the focus stays with the file', async ({ page }) => {
  await open(page, 'merge-pdf');
  await put(page, [await samplePdf('A'), await samplePdf('B'), await samplePdf('C')]);
  await page.getByRole('button', { name: 'Move C.pdf up' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Move C.pdf up' })).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await names(page)).toEqual(['C.pdf', 'A.pdf', 'B.pdf']);
  await expect(page.getByRole('button', { name: 'Move C.pdf down' })).toBeFocused();
  await expect(page.getByText('C.pdf is now 1 of 3.')).toBeAttached();
  await page.getByRole('button', { name: 'Remove A.pdf' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Remove B.pdf' })).toBeFocused();
});
test('files are put in order with the mouse, and Escape cancels', async ({ page }) => {
  await open(page, 'merge-pdf');
  await put(page, [await samplePdf('A'), await samplePdf('B'), await samplePdf('C')]);
  const at = async (i: number) => (await page.locator('.handle').nth(i).boundingBox())!;
  const pull = async () => {
    const a = await at(0),
      c = await at(2);
    await page.mouse.move(a.x + 10, a.y + 15);
    await page.mouse.down();
    await page.mouse.move(c.x + 10, c.y + 20, { steps: 6 });
  };
  await pull();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await names(page)).toEqual(['A.pdf', 'B.pdf', 'C.pdf']);
  await pull();
  await page.mouse.up();
  expect(await names(page)).toEqual(['B.pdf', 'C.pdf', 'A.pdf']);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  await ready(page);
  const r = await readPdf((await saveFile(page)).data);
  expect([r.pages[0], r.pages[3], r.pages[6]].map((p) => p[0])).toEqual(['B', 'C', 'A']);
});
test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  test('files are put in order with a finger', async ({ page }) => {
    await open(page, 'merge-pdf');
    await put(page, [await samplePdf('A'), await samplePdf('B')]);
    await page.locator('.handle').first().scrollIntoViewIfNeeded();
    const a = (await page.locator('.handle').first().boundingBox())!,
      b = (await page.locator('.handle').last().boundingBox())!;
    expect(a.width).toBeGreaterThanOrEqual(44);
    const cdp = await page.context().newCDPSession(page),
      touch = (type: string, y?: number) =>
        cdp.send('Input.dispatchTouchEvent', {
          type: type as 'touchStart',
          touchPoints: y === undefined ? [] : [{ x: a.x + 20, y }],
        });
    await touch('touchStart', a.y + 20);
    for (let i = 1; i <= 6; i++) await touch('touchMove', a.y + 20 + ((b.y - a.y + 10) * i) / 6);
    await touch('touchEnd');
    expect(await names(page)).toEqual(['B.pdf', 'A.pdf']);
  });
});
test('organised pages keep the keyboard focus when they move', async ({ page }) => {
  await open(page, 'organize-pdf');
  await put(page, await samplePdf());
  await page.getByRole('button', { name: 'Move page 1 later' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Move page 1 later' })).toBeFocused();
  await expect(page.getByText('Page 1 is now 2 of 3.')).toBeAttached();
});
test('a slow job says so, can be stopped, and keeps the files', async ({ page }) => {
  await open(page, 'word-to-pdf');
  let asked = 0;
  await page.route('**/v1/convert/**', () => void asked++); // Never answers.
  await put(page, { ...text, name: 'a.docx' });
  await page.getByRole('button', { name: 'Convert to PDF' }).click();
  await expect(page.getByRole('progressbar', { name: 'Working on our server' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove a.docx' })).toBeDisabled();
  await expect(page.getByText('Still working.')).toBeVisible({ timeout: 12_000 });
  const cut = page.waitForEvent('requestfailed');
  await page.getByRole('button', { name: 'Stop' }).click();
  await cut;
  expect(asked).toBe(1);
  await expect(page.getByText('Stopped. Your files are still here.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Convert to PDF' })).toBeFocused();
  expect(await names(page)).toEqual(['a.docx']);
});
test('a result goes on to the next tool, and the settings can be changed', async ({ page }) => {
  await open(page, 'merge-pdf');
  await put(page, [await samplePdf('A'), await samplePdf('B')]);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  await ready(page);
  await page.getByRole('button', { name: 'Change something' }).click();
  expect(await names(page)).toEqual(['A.pdf', 'B.pdf']);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  await ready(page);
  const { name } = await saveFile(page);
  await expect(page.getByText('The download has started.')).toBeVisible();
  const next = page.locator('.next');
  await expect(next.getByRole('link', { name: 'Merge PDF' })).toHaveCount(0);
  await next.getByRole('link', { name: 'Add page numbers' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add page numbers');
  expect(await names(page)).toEqual([name]);
  await page.getByRole('button', { name: 'Add page numbers' }).click();
  await ready(page);
  expect((await readPdf((await saveFile(page)).data)).pages).toHaveLength(6);
});
test('several pictures go on together', async ({ page }) => {
  await open(page, 'png-to-jpg');
  const p = await photo(page, 'image/png', 300, 200);
  await put(page, [p, { ...p, name: 'two.png' }]);
  await page.getByRole('button', { name: 'Convert to JPG' }).click();
  await ready(page);
  await expect(page.locator('.next').getByRole('link', { name: 'Image cropper' })).toHaveCount(0);
  await page.locator('.next').getByRole('link', { name: 'JPG to PDF' }).click();
  await expect(page.locator('.files .name')).toHaveText(['photo.jpg', 'two.jpg']);
});
test('a locked PDF leads to Unlock PDF, and the file goes along', async ({ page }) => {
  await open(page, 'protect-pdf');
  await put(page, await samplePdf('Safe'));
  for (const l of ['Password', 'Type it again']) await page.getByLabel(l, { exact: true }).fill('test1234');
  await page.getByRole('button', { name: 'Protect PDF' }).click();
  await ready(page);
  await expect(page.locator('.next')).toHaveCount(0);
  const locked = await saveFile(page);
  await open(page, 'split-pdf');
  await put(page, { name: 'Safe.pdf', mimeType: 'application/pdf', buffer: locked.data });
  await page.getByRole('button', { name: 'Split PDF' }).click();
  await expect(page.getByRole('button', { name: 'Split PDF' })).toBeFocused();
  await page.getByRole('link', { name: 'Open Unlock PDF' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Unlock PDF');
  expect(await names(page)).toEqual(['Safe.pdf']);
});
