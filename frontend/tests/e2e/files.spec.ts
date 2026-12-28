import { inflateSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { unzipSync, strFromU8 } from 'fflate';
import { formPdf, photo, put, readPdf, ready, samplePdf, saveFile, turnedPdf } from './fixtures';

const open = async (page: import('@playwright/test').Page, slug: string) => {
  await page.goto(`/tools/${slug}`);
  await page.waitForLoadState('networkidle');
};
const go = async (page: import('@playwright/test').Page, name: string | RegExp) => {
  await page.getByRole('button', { name, exact: typeof name === 'string' }).click();
  await ready(page);
};
/** Everything inside the file, unpacked, so hidden leftovers are found too. */
const raw = (b: Buffer) => {
  let s = b.toString('latin1');
  for (const m of s.matchAll(/stream\r?\n/g)) {
    const at = m.index + m[0].length,
      end = b.indexOf('endstream', at);
    try {
      s += inflateSync(b.subarray(at, end)).toString('latin1');
    } catch {
      /* not compressed */
    }
  }
  return s;
};
const hexOf = (s: string) => Buffer.from(s).toString('hex').toUpperCase();

test('merge', async ({ page }) => {
  await open(page, 'merge-pdf');
  await put(page, [await samplePdf('Alpha'), await samplePdf('Beta')]);
  await page.getByRole('button', { name: 'Move Beta.pdf up' }).click();
  await go(page, 'Merge PDFs');
  const r = await readPdf((await saveFile(page)).data);
  expect(r.pages).toHaveLength(6);
  expect(r.pages[0]).toContain('Beta');
  expect(r.pages[3]).toContain('Alpha');
});
test('split by range', async ({ page }) => {
  await open(page, 'split-pdf');
  await put(page, await samplePdf());
  await page.getByLabel('Split into').selectOption('ranges');
  await page.getByLabel('Ranges', { exact: true }).fill('1-2, 3');
  await go(page, 'Split PDF');
  const z = unzipSync(new Uint8Array((await saveFile(page)).data));
  expect(Object.keys(z)).toEqual(['Alpha-pages-1-2.pdf', 'Alpha-page-3.pdf']);
  expect((await readPdf(Buffer.from(z['Alpha-pages-1-2.pdf']))).pages).toHaveLength(2);
});
test('removed pages are really gone', async ({ page }) => {
  await open(page, 'remove-pages');
  await put(page, await samplePdf());
  await page.getByRole('button', { name: 'Page 2', exact: true }).click();
  await go(page, 'Remove pages');
  const { data } = await saveFile(page),
    r = await readPdf(data);
  expect(r.pages).toHaveLength(2);
  expect(r.pages[1]).toContain('page 3');
  expect(raw(data)).not.toContain(hexOf('secret2'));
  expect(raw(data)).toContain(hexOf('secret1'));
});
test('extract, organize and rotate', async ({ page }) => {
  await open(page, 'extract-pages');
  await put(page, await samplePdf());
  await page.getByLabel('Or type the pages').fill('3');
  await go(page, 'Extract pages');
  expect((await readPdf((await saveFile(page)).data)).pages).toEqual([expect.stringContaining('page 3')]);
  await open(page, 'organize-pdf');
  await put(page, await samplePdf());
  await page.getByRole('button', { name: 'Move page 3 earlier' }).click();
  await page.getByRole('button', { name: 'Turn page 1' }).click();
  await go(page, 'Save PDF');
  let r = await readPdf((await saveFile(page)).data);
  expect(r.pages[1]).toContain('page 3');
  expect(r.sizes[0]).toEqual([600, 400]);
  await open(page, 'rotate-pdf');
  await put(page, await samplePdf());
  await page.getByRole('button', { name: 'All right' }).click();
  await go(page, 'Save PDF');
  r = await readPdf((await saveFile(page)).data);
  expect(r.sizes).toEqual([
    [600, 400],
    [600, 400],
    [600, 400],
  ]);
});
test('compress keeps text and shrinks photos', async ({ page }) => {
  await open(page, 'compress-pdf');
  const f = await samplePdf('Alpha', (await photo(page, 'image/jpeg', 2400, 2400)).buffer);
  await put(page, f);
  await page.getByLabel('Compression').selectOption('strong');
  await go(page, 'Compress PDF');
  const { data } = await saveFile(page);
  expect(data.length).toBeLessThan(f.buffer.length * 0.4);
  expect((await readPdf(data)).pages[0]).toContain('Alpha body text');
});
test('protect, then unlock', async ({ page }) => {
  await open(page, 'protect-pdf');
  await put(page, await samplePdf());
  await page.getByLabel('Password', { exact: true }).fill('tea-time');
  await page.getByLabel('Type it again').fill('tea-time');
  await go(page, 'Protect PDF');
  const { data } = await saveFile(page);
  await expect(readPdf(data)).rejects.toThrow(/password/i);
  expect((await readPdf(data, 'tea-time')).pages[0]).toContain('Alpha body');
  const locked = { name: 'locked.pdf', mimeType: 'application/pdf', buffer: data };
  await open(page, 'unlock-pdf');
  await put(page, locked);
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Unlock PDF' }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('does not open');
  await page.getByLabel('Password').fill('tea-time');
  await go(page, 'Unlock PDF');
  expect((await readPdf((await saveFile(page)).data)).pages[2]).toContain('page 3');
});
test('page numbers sit at the bottom, on turned pages too', async ({ page }) => {
  await open(page, 'add-page-numbers');
  await put(page, await turnedPdf());
  await page.getByLabel('Style').selectOption('Page {n} of {t}');
  await go(page, 'Add page numbers');
  const r = await readPdf((await saveFile(page)).data);
  r.pages.forEach((t, i) => {
    expect(t).toBe(`Page ${i + 1} of 4`);
    const [w, h] = r.sizes[i],
      p = r.places[i][0];
    expect(p.y).toBeGreaterThan(h - 45);
    expect(Math.abs(p.x - w / 2)).toBeLessThan(50);
  });
});
test('watermark in Latin and Nepali', async ({ page }) => {
  await open(page, 'add-watermark');
  await put(page, await samplePdf());
  await go(page, 'Add watermark');
  expect((await readPdf((await saveFile(page)).data)).pages[2]).toContain('CONFIDENTIAL');
  await page.getByRole('button', { name: 'Start again' }).click();
  await put(page, await samplePdf());
  await page.getByLabel('Text', { exact: true }).fill('गोप्य');
  await go(page, 'Add watermark');
  expect(raw((await saveFile(page)).data)).toContain('/Image');
});
test('pictures to PDF and back', async ({ page }) => {
  await open(page, 'jpg-to-pdf');
  await put(page, [await photo(page), await photo(page, 'image/png', 300, 600)]);
  await go(page, 'Make PDF');
  const { data } = await saveFile(page);
  expect((await readPdf(data)).sizes).toEqual([
    [842, 595],
    [595, 842],
  ]);
  await open(page, 'pdf-to-jpg');
  await put(page, { name: 'a.pdf', mimeType: 'application/pdf', buffer: data });
  await go(page, 'Convert pages');
  const z = unzipSync(new Uint8Array((await saveFile(page)).data));
  expect(Object.keys(z)).toEqual(['a-1.jpg', 'a-2.jpg']);
  expect([...z['a-1.jpg'].slice(0, 2)]).toEqual([0xff, 0xd8]);
});
test('PDF to Word, Excel, PowerPoint and Markdown', async ({ page }) => {
  const f = await samplePdf(),
    run = async (slug: string, button: string) => {
      await open(page, slug);
      await put(page, f);
      await go(page, button);
      return saveFile(page);
    };
  const doc = strFromU8(
    unzipSync(new Uint8Array((await run('pdf-to-word', 'Convert to Word')).data))['word/document.xml'],
  );
  expect(doc).toContain('Alpha heading 1');
  expect(doc).toContain('Heading1');
  expect(doc).toContain('body text on page 3');
  const sheet = strFromU8(
    unzipSync(new Uint8Array((await run('pdf-to-excel', 'Convert to Excel')).data))[
      'xl/worksheets/sheet1.xml'
    ],
  );
  expect(sheet).toMatch(/r="A\d+"[^>]*><is><t[^>]*>Tea/);
  expect(sheet).toMatch(/r="B\d+"><v>60/);
  await open(page, 'pdf-to-powerpoint');
  await put(page, f);
  await page.getByLabel('Slides as').selectOption('text');
  await go(page, 'Convert to PowerPoint');
  const ppt = unzipSync(new Uint8Array((await saveFile(page)).data));
  expect(strFromU8(ppt['ppt/slides/slide3.xml'])).toContain('Alpha heading 3');
  expect((await run('pdf-to-markdown', 'Convert to Markdown')).data.toString()).toContain(
    '# Alpha heading 1',
  );
});
test('bold and italic words stay bold and italic', async ({ page }) => {
  const d = await PDFDocument.create(),
    p = d.addPage([400, 400]);
  let x = 40;
  for (const [text, font] of [
    ['Please ', StandardFonts.Helvetica],
    ['reply now ', StandardFonts.HelveticaBold],
    ['or call ', StandardFonts.Helvetica],
    ['the office', StandardFonts.HelveticaOblique],
  ] as const) {
    const f = await d.embedFont(font);
    p.drawText(text, { x, y: 300, size: 12, font: f });
    x += f.widthOfTextAtSize(text, 12);
  }
  await open(page, 'pdf-to-word');
  await put(page, { name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) });
  await go(page, 'Convert to Word');
  const doc = strFromU8(unzipSync(new Uint8Array((await saveFile(page)).data))['word/document.xml']);
  expect(doc).toMatch(/<w:b\/>(?:(?!<\/w:r>).)*reply now/);
  expect(doc).toMatch(/<w:i\/>(?:(?!<\/w:r>).)*the office/);
  expect(doc).not.toMatch(/<w:b\/>(?:(?!<\/w:r>).)*Please/);
});
test('PDF to Word keeps tables and pictures, or only the text', async ({ page }) => {
  const d = await PDFDocument.create(),
    p = d.addPage([400, 400]),
    f = await d.embedFont(StandardFonts.Helvetica);
  const photo = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 60;
    c.height = 40;
    const g = c.getContext('2d')!;
    g.fillStyle = '#c03020';
    g.fillRect(0, 0, 60, 40);
    return c.toDataURL('image/jpeg');
  });
  p.drawImage(await d.embedJpg(photo), { x: 40, y: 60, width: 120, height: 80 });
  for (const y of [300, 325, 350]) p.drawLine({ start: { x: 40, y }, end: { x: 340, y }, thickness: 1 });
  for (const x of [40, 190, 340]) p.drawLine({ start: { x, y: 300 }, end: { x, y: 350 }, thickness: 1 });
  p.drawText('Region', { x: 46, y: 333, size: 11, font: f });
  p.drawText('Total', { x: 196, y: 333, size: 11, font: f });
  p.drawText('Pokhara', { x: 46, y: 308, size: 11, font: f });
  p.drawText('3180', { x: 196, y: 308, size: 11, font: f });
  const file = { name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) };
  await open(page, 'pdf-to-word');
  await put(page, file);
  await go(page, 'Convert to Word');
  let zip = unzipSync(new Uint8Array((await saveFile(page)).data));
  let doc = strFromU8(zip['word/document.xml']);
  expect(doc.match(/<w:tr[ >]/g)).toHaveLength(2);
  expect(doc.match(/<w:tc>/g)).toHaveLength(4);
  const pictures = Object.keys(zip).filter((n) => n.startsWith('word/media/'));
  expect(pictures).toHaveLength(1);
  // At the size it has on the page.
  expect(doc).toContain(`cx="${120 * 12700}" cy="${80 * 12700}"`);

  await open(page, 'pdf-to-word');
  await put(page, file);
  await page.getByLabel('Keep').selectOption('text');
  await go(page, 'Convert to Word');
  zip = unzipSync(new Uint8Array((await saveFile(page)).data));
  doc = strFromU8(zip['word/document.xml']);
  expect(doc).toContain('Pokhara');
  expect(doc).not.toContain('<w:tbl>');
});
const drag = async (page: import('@playwright/test').Page, a: [number, number], b: [number, number]) => {
  const s = page.locator('.sheet');
  await s.scrollIntoViewIfNeeded();
  await expect.poll(async () => (await s.boundingBox())!.width).toBeGreaterThan(300);
  const r = (await s.boundingBox())!,
    k = r.width / 400;
  await page.mouse.move(r.x + a[0] * k, r.y + a[1] * k);
  await page.mouse.down();
  await page.mouse.move(r.x + b[0] * k, r.y + b[1] * k, { steps: 6 });
  await page.mouse.up();
};
test('redaction removes the text for good', async ({ page }) => {
  await open(page, 'redact-pdf');
  await put(page, await samplePdf());
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByText('Page 2 of 3')).toBeVisible();
  await drag(page, [30, 80], [380, 115]);
  await go(page, 'Remove for good');
  const { data } = await saveFile(page),
    r = await readPdf(data);
  expect(r.pages).toHaveLength(3);
  expect(r.pages[1]).toBe('');
  expect(r.pages[0]).toContain('secret1');
  const all = raw(data);
  expect(all).not.toContain(hexOf('secret2'));
  expect(all).not.toContain(hexOf('body text on page 2'));
});
test('crop, edit and sign', async ({ page }) => {
  await open(page, 'crop-pdf');
  await put(page, await samplePdf());
  await drag(page, [50, 50], [250, 350]);
  await go(page, 'Crop PDF');
  const c = await readPdf((await saveFile(page)).data);
  for (const [w, h] of c.sizes) {
    expect(Math.abs(w - 200)).toBeLessThan(4);
    expect(Math.abs(h - 300)).toBeLessThan(4);
  }
  await open(page, 'edit-pdf');
  await put(page, await samplePdf());
  await drag(page, [100, 200], [100, 200]);
  await page.getByLabel('Text on the page').fill('Added by me');
  await page.getByRole('button', { name: 'Box', exact: true }).click();
  await drag(page, [60, 300], [160, 360]);
  await go(page, 'Save PDF');
  const e = await readPdf((await saveFile(page)).data);
  const t = e.places[0].find((x) => x.str === 'Added by me')!;
  expect(Math.abs(t.x - 100)).toBeLessThan(6);
  expect(Math.abs(t.y - 204)).toBeLessThan(12);
  await open(page, 'sign-pdf');
  await put(page, await samplePdf());
  const pad = (await page.locator('.pad').boundingBox())!;
  await page.mouse.move(pad.x + 40, pad.y + 90);
  await page.mouse.down();
  await page.mouse.move(pad.x + 160, pad.y + 40, { steps: 5 });
  await page.mouse.move(pad.x + 260, pad.y + 120, { steps: 5 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Use this signature' }).click();
  await expect(page.locator('.sheet .obj img')).toBeVisible();
  await go(page, 'Save signed PDF');
  expect(raw((await saveFile(page)).data)).toContain('/Image');
});
test('forms can be filled and added to', async ({ page }) => {
  await open(page, 'pdf-forms');
  await put(page, await formPdf());
  await page.getByLabel('Full name').fill('Asha Rai');
  await page.getByLabel('Agree').check();
  await page.getByRole('button', { name: 'Text field' }).click();
  await drag(page, [50, 200], [200, 225]);
  await page.getByLabel('Field name').fill('City');
  await go(page, 'Save PDF');
  const f = (await PDFDocument.load((await saveFile(page)).data)).getForm();
  expect(f.getTextField('Full name').getText()).toBe('Asha Rai');
  expect(f.getCheckBox('Agree').isChecked()).toBe(true);
  expect(f.getTextField('City')).toBeTruthy();
});
test('compare shows changed words', async ({ page }) => {
  await open(page, 'compare-pdf');
  await put(page, await samplePdf('Alpha'));
  await expect(page.locator('.files li')).toHaveCount(1);
  await put(page, await samplePdf('Beta'));
  await page.getByRole('button', { name: 'Compare PDFs' }).click();
  await expect(page.locator('ins').first()).toContainText('Beta');
  await expect(page.locator('del').first()).toContainText('Alpha');
});
test('a broken or locked file gives a clear message', async ({ page }) => {
  await open(page, 'merge-pdf');
  await put(page, [
    await samplePdf(),
    { name: 'bad.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') },
  ]);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('could not be read');
});

const magic: Record<string, number[]> = {
  jpg: [0xff, 0xd8],
  png: [0x89, 0x50],
  webp: [0x52, 0x49],
  bmp: [0x42, 0x4d],
  gif: [0x47, 0x49],
  ico: [0, 0, 1, 0],
};
for (const pair of [
  'jpg-png',
  'png-jpg',
  'webp-jpg',
  'webp-png',
  'jpg-webp',
  'png-webp',
  'jpg-bmp',
  'png-bmp',
  'jpg-gif',
  'png-gif',
  'jpg-ico',
  'png-ico',
])
  test(`picture ${pair}`, async ({ page }) => {
    const [a, b] = pair.split('-');
    await open(page, `${a}-to-${b}`);
    await put(page, await photo(page, `image/${a.replace('jpg', 'jpeg')}`, 200, 150));
    await go(page, /^Convert to/);
    const f = await saveFile(page);
    expect(f.name).toBe(`photo.${b}`);
    expect([...f.data.subarray(0, magic[b].length)]).toEqual(magic[b]);
  });
test('picture sizes', async ({ page }) => {
  const size = async (d: Buffer) =>
    page.evaluate(async (b) => {
      const x = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob());
      return [x.width, x.height];
    }, d.toString('base64'));
  const run = async (slug: string, set?: () => Promise<unknown>, button: RegExp = /pictures?$/) => {
    await open(page, slug);
    await put(page, await photo(page, 'image/png', 200, 100));
    await set?.();
    await page.locator('.btn.main', { hasText: button }).click();
    await ready(page);
    return size((await saveFile(page)).data);
  };
  expect(await run('image-resizer', () => page.getByLabel('Width', { exact: true }).fill('100'))).toEqual([
    100, 50,
  ]);
  expect(await run('image-enlarger')).toEqual([400, 200]);
  expect(await run('rotate-image')).toEqual([100, 200]);
  expect(await run('flip-image')).toEqual([200, 100]);
  expect(
    await run('image-cropper', async () => {
      await page.getByLabel('Width', { exact: true }).fill('60');
      await page.getByLabel('Height', { exact: true }).fill('40');
    }),
  ).toEqual([60, 40]);
});
test('ICO files, there and back', async ({ page }) => {
  await open(page, 'ico-converter');
  await put(page, await photo(page, 'image/png', 256, 256));
  await go(page, 'Make ICO');
  const i = await saveFile(page);
  expect(i.data.readUInt16LE(4)).toBe(4);
  await open(page, 'ico-to-png');
  await put(page, { name: 'a.ico', mimeType: 'image/x-icon', buffer: i.data });
  await go(page, 'Convert to PNG');
  const p = await saveFile(page);
  expect(p.data.readUInt32BE(16)).toBe(256);
});
test('image compressor', async ({ page }) => {
  await open(page, 'image-compressor');
  const f = await photo(page);
  await put(page, f);
  await go(page, 'Compress pictures');
  expect((await saveFile(page)).data.length).toBeLessThan(f.buffer.length);
});
test('QR code, made and read', async ({ page }) => {
  await open(page, 'qr-code-generator');
  await page.getByRole('textbox', { name: 'Link or text' }).fill('https://example.org/tea');
  await page.waitForTimeout(400);
  const q = await saveFile(page, /^PNG$/);
  await open(page, 'qr-code-decoder');
  await put(page, { name: 'q.png', mimeType: 'image/png', buffer: q.data });
  await expect(page.locator('output')).toHaveText('https://example.org/tea');
});
test('tools that need the browser parser', async ({ page }) => {
  await open(page, 'xml-to-json');
  await page.getByRole('button', { name: 'Try an example' }).click();
  await expect(page.locator('output')).toContainText('"@id": "1"');
  await open(page, 'html-decode');
  await page.getByRole('button', { name: 'Try an example' }).click();
  await expect(page.locator('output')).toHaveText('<b>Café & bar</b>');
});
test('JSON editor and colours', async ({ page }) => {
  await open(page, 'json-editor');
  await page.getByLabel('shop').fill('Hill Tea');
  await expect(page.locator('#j')).toHaveValue(/Hill Tea/);
  await open(page, 'color-converter');
  await page.getByLabel('Any colour').fill('teal');
  await expect(page.locator('.work table')).toContainText('#008080');
});
