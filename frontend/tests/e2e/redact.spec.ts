import { inflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts, degrees } from '@cantoo/pdf-lib';
import { photo, put, readPdf, ready, saveFile, samplePdf, type Up } from './fixtures';

const open = async (page: Page) => {
  await page.goto('/tools/redact-pdf');
  await page.waitForLoadState('networkidle');
};
const look = async (page: Page, text: string) => {
  await page.getByLabel('Find a word or phrase').fill(text);
  await page.getByRole('button', { name: 'Find', exact: true }).click();
};
const save = async (page: Page) => {
  await page.getByRole('button', { name: 'Remove for good' }).click();
  await ready(page);
  return (await saveFile(page)).data;
};
/** The whole file with every packed part unpacked. */
async function insides(data: Buffer) {
  const parts = [data];
  for (const m of data.toString('latin1').matchAll(/stream\r?\n/g)) {
    const at = m.index + m[0].length;
    try {
      parts.push(inflateSync(data.subarray(at, data.indexOf('endstream', at))));
    } catch {
      /* not packed */
    }
  }
  return Buffer.concat(parts).toString('latin1').toLowerCase();
}
/** True when the words are in the file in any of the ways a PDF writes text. */
const holds = (all: string, words: string) => {
  const b = Buffer.from(words),
    wide = Buffer.from([...words].flatMap((c) => [0, c.charCodeAt(0)]));
  return [b.toString('latin1'), b.toString('hex'), wide.toString('latin1'), wide.toString('hex')].some((x) =>
    all.includes(x.toLowerCase()),
  );
};
/** The secret on a straight page, a turned page, in an answer, a comment, a link, the title and an outline. */
async function secrets(): Promise<{ up: Up; width: number; left: number }> {
  const d = await PDFDocument.create(),
    f = await d.embedFont(StandardFonts.Helvetica);
  d.setTitle('About Zanzibar');
  d.setSubject('zanzibar plan');
  const one = d.addPage([400, 600]);
  one.drawText('Meet at Zanzibar Hotel tonight', { x: 40, y: 500, size: 16, font: f });
  one.drawText('Mail asha@example.org or call +977 9841234567', { x: 40, y: 460, size: 11, font: f });
  one.drawText('Card 4111 1111 1111 1111', { x: 40, y: 430, size: 11, font: f });
  const two = d.addPage([400, 600]);
  two.setRotation(degrees(90));
  two.drawText('ZANZIBAR again', { x: 60, y: 300, size: 14, font: f });
  const three = d.addPage([400, 600]);
  three.drawText('Nothing private on this page', { x: 40, y: 500, size: 14, font: f });
  const four = d.addPage([400, 600]);
  four.drawText('A form', { x: 40, y: 500, size: 14, font: f });
  const t = d.getForm().createTextField('place');
  t.setText('Zanzibar');
  t.addToPage(four, { x: 40, y: 400, width: 200, height: 24 });
  const five = d.addPage([400, 600]);
  five.drawText('A comment and a link', { x: 40, y: 500, size: 14, font: f });
  const add = (o: object) =>
    five.node.addAnnot(
      d.context.register(d.context.obj({ Type: 'Annot', Rect: [40, 300, 80, 330], ...o } as never)),
    );
  add({ Subtype: 'Text', Contents: PDFString.of('ask about Zanzibar') });
  add({ Subtype: 'Link', A: { S: 'URI', URI: PDFString.of('https://example.org/zanzibar') } });
  const outline = d.context.nextRef(),
    item = d.context.register(
      d.context.obj({ Title: PDFString.of('Zanzibar'), Parent: outline, Dest: [one.ref, 'Fit'] } as never),
    );
  d.context.assign(outline, d.context.obj({ Type: 'Outlines', First: item, Last: item, Count: 1 } as never));
  d.catalog.set(PDFName.of('Outlines'), outline);
  await d.attach(Buffer.from('zanzibar in a file'), 'zanzibar.txt', { mimeType: 'text/plain' });
  return {
    up: { name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) },
    width: f.widthOfTextAtSize('Zanzibar', 16),
    left: 40 + f.widthOfTextAtSize('Meet at ', 16),
  };
}
/** The picture of a redacted page, and how dark a part of it is. */
async function darkness(page: Page, data: Buffer, n: number, area: [number, number, number, number]) {
  const d = await PDFDocument.load(data),
    x = d.getPage(n).node.normalizedEntries().XObject,
    img = d.context.lookup(x.get(x.keys()[0])) as PDFRawStream;
  return page.evaluate(
    async ([b64, [l, t, r, b], w]) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`)).blob()),
        c = new OffscreenCanvas(bmp.width, bmp.height),
        g = c.getContext('2d')!,
        k = bmp.width / w;
      g.drawImage(bmp, 0, 0);
      const px = g.getImageData(l * k, t * k, (r - l) * k, (b - t) * k).data;
      let light = 0;
      for (let i = 0; i < px.length; i += 4) light = Math.max(light, px[i]);
      return light;
    },
    [Buffer.from(img.contents).toString('base64'), area, d.getPage(n).getWidth()] as const,
  );
}

test('a found word is gone from every part of the saved file', async ({ page }) => {
  const { up, width, left } = await secrets();
  const before = await insides(up.buffer);
  expect(holds(before, 'zanzibar')).toBe(true);
  await open(page);
  await put(page, up);
  await look(page, 'zanzibar');
  // Page 1, page 2, the answer, the comment and the link.
  await expect(page.getByRole('status').filter({ hasText: 'Found 5 matches' })).toBeVisible();
  await expect(page.locator('.hits li')).toHaveCount(5);
  await expect(page.locator('.hits')).toContainText('in a comment');
  await expect(page.locator('.sheet .hit.on')).toHaveCount(1);
  const data = await save(page),
    r = await readPdf(data);
  expect(holds(await insides(data), 'zanzibar')).toBe(false);
  expect(r.pages.join(' ').toLowerCase()).not.toContain('zanzibar');
  expect(r.pages).toHaveLength(5);
  expect(r.pages[2]).toContain('Nothing private on this page');
  // On the picture that replaces page 1, the word is solid black from end to end.
  expect(await darkness(page, data, 0, [left, 86, left + width, 103])).toBeLessThan(40);
  expect(await darkness(page, data, 0, [40, 86, left - 6, 103])).toBeGreaterThan(200);
});
test('emails, phone numbers and card numbers', async ({ page }) => {
  await open(page);
  await put(page, (await secrets()).up);
  for (const [name, found] of [
    ['Emails', 'asha@example.org'],
    ['Phone numbers', '+977 9841234567'],
    ['Card numbers', '4111 1111 1111 1111'],
  ]) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.locator('.hits mark').filter({ hasText: found })).toHaveCount(1);
  }
  await expect(page.locator('.hits li')).toHaveCount(3);
  const all = await insides(await save(page));
  for (const s of ['asha@example.org', '9841234567', '4111 1111']) expect(holds(all, s)).toBe(false);
});
test('unticked matches stay', async ({ page }) => {
  await open(page);
  await put(page, await samplePdf());
  await look(page, 'heading');
  await expect(page.locator('.hits li')).toHaveCount(3);
  await page.locator('.hits input').nth(0).uncheck();
  await page.locator('.hits input').nth(2).uncheck();
  await expect(page.locator('main')).toContainText('1 of 3 matches will be blacked out');
  await page.getByRole('button', { name: /on page 2$/ }).click();
  await expect(page.getByText('Page 2 of 3')).toBeVisible();
  await expect(page.locator('.sheet .hit.on')).toHaveCount(1);
  const r = await readPdf(await save(page));
  expect(r.pages[0]).toContain('heading 1');
  expect(r.pages[1]).toBe('');
  expect(r.pages[2]).toContain('heading 3');
});
test('nothing ticked, nothing found and an empty search each say so', async ({ page }) => {
  await open(page);
  await put(page, await samplePdf());
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('Type a word');
  await look(page, 'giraffe');
  await expect(page.getByText('Nothing found for “giraffe”.')).toBeVisible();
  await page.getByRole('button', { name: 'Remove for good' }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('Find something, or draw a black box');
});
test('a scanned page gives a warning', async ({ page }) => {
  await open(page);
  const d = await PDFDocument.create(),
    f = await d.embedFont(StandardFonts.Helvetica);
  d.addPage([400, 600]).drawText('Plain page', { x: 40, y: 500, font: f });
  d.addPage([400, 600]).drawImage(await d.embedJpg((await photo(page)).buffer), {
    x: 0,
    y: 0,
    width: 400,
    height: 600,
  });
  await put(page, { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) });
  await look(page, 'plain');
  await expect(page.getByRole('note')).toContainText('Page 2 is probably scanned');
  await expect(page.locator('.hits li')).toHaveCount(1);
});
