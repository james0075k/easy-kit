import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { photoDetails } from '../../src/engines/files/exif';
import { photo, put, readPdf, ready, saveFile, type Up } from './fixtures';

const folder = 'tests/files';
const heic = (name: string): Up => ({
  name,
  mimeType: '',
  buffer: readFileSync(`${folder}/${name}`),
});
// Stored lying on its side with a rotation, in Display P3, with a location, a serial number and a maker note.
const made = 'made-turned.heic';
const real = existsSync(folder)
  ? readdirSync(folder).filter((f) => /\.hei[cf]$/i.test(f) && !f.startsWith('made-'))
  : [];

const open = async (page: Page, slug: string) => {
  await page.goto(`/tools/${slug}`);
  await page.waitForLoadState('networkidle');
};
const convert = async (page: Page, name: string | RegExp = 'Convert to JPG') => {
  await page.getByRole('button', { name, exact: typeof name === 'string' }).click();
  await ready(page);
};
/** The size and some colours of a picture, as the browser shows it. */
const look = (page: Page, data: Buffer, at: [number, number][] = []) =>
  page.evaluate(
    async ([b64, at]) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`)).blob());
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const g = c.getContext('2d')!;
      g.drawImage(bmp, 0, 0);
      return {
        size: [bmp.width, bmp.height],
        colours: at.map(([x, y]) => [...g.getImageData(x, y, 1, 1).data.slice(0, 3)]),
      };
    },
    [data.toString('base64'), at] as const,
  );
const near = (a: number[], b: number[]) =>
  a.forEach((x, i) => expect(Math.abs(x - b[i]), `${a} should be near ${b}`).toBeLessThan(14));
/** The EXIF block of a JPG in the form HEIC uses, or null. */
const details = (jpg: Buffer) => {
  if (jpg.readUInt16BE(2) !== 0xffe1) return null;
  return new Uint8Array(Buffer.concat([Buffer.alloc(4), jpg.subarray(12, 4 + jpg.readUInt16BE(4))]));
};

test('HEIC to JPG: upright, right colours, no location', async ({ page }) => {
  await open(page, 'heic-to-jpg');
  await put(page, heic(made));
  await expect(page.getByLabel('Remove location data')).toBeChecked();
  await convert(page);
  const f = await saveFile(page);
  expect(f.name).toBe('made-turned.jpg');
  const p = await look(page, f.data, [
    [550, 50],
    [50, 50],
    [50, 750],
  ]);
  expect(p.size).toEqual([600, 800]);
  near(p.colours[0], [255, 0, 0]);
  expect(p.colours[1][2]).toBeGreaterThan(200);
  expect(p.colours[1][0]).toBeLessThan(60);
  near(p.colours[2], [200, 200, 200]);
  const text = f.data.toString('latin1');
  expect(text).toContain('2026:01:02 03:04:05');
  expect(text).toContain('TestCam');
  for (const secret of ['SERIAL', 'private maker', '+05:45']) expect(text).not.toContain(secret);
  expect(photoDetails(details(f.data)!, true).hadLocation).toBe(false);
  await expect(page.locator('main')).toContainText('That was removed.');
});
test('HEIC to JPG keeps the location when asked', async ({ page }) => {
  await open(page, 'heic-to-jpg');
  await put(page, heic(made));
  await page.getByLabel('Remove location data').uncheck();
  await convert(page);
  const f = await saveFile(page);
  expect(photoDetails(details(f.data)!, true).hadLocation).toBe(true);
  expect(f.data.toString('latin1')).not.toContain('SERIAL');
  await expect(page.locator('main')).toContainText('still says so');
});
test('HEIC to PDF', async ({ page }) => {
  await open(page, 'heic-to-pdf');
  await put(page, [heic(made), { ...heic(made), name: 'two.HEIC' }]);
  await convert(page, 'Make PDF');
  const f = await saveFile(page);
  expect((await readPdf(f.data)).sizes).toEqual([
    [595, 842],
    [595, 842],
  ]);
  // The JPG inside the PDF is stored as it is, so its details can be read from there.
  const at = f.data.indexOf(Buffer.from([0xff, 0xd8, 0xff, 0xe1]));
  expect(at).toBeGreaterThan(0);
  expect(photoDetails(details(f.data.subarray(at))!, true).hadLocation).toBe(false);
});
test('nothing is sent away, and the decoder loads only when it is needed', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => asked.push(`${r.method()} ${r.url()}`));
  await open(page, 'jpg-to-png');
  await open(page, 'heic-to-jpg');
  expect(asked.filter((u) => u.includes('/heif/'))).toEqual([]);
  await put(page, heic(made));
  await convert(page);
  expect(asked.some((u) => u.endsWith('/heif/libheif.wasm'))).toBe(true);
  expect(asked.filter((u) => !u.startsWith('GET '))).toEqual([]);
  expect(asked.filter((u) => !/^GET (http:\/\/localhost:3000|blob:|data:)/.test(u))).toEqual([]);
});
test('broken photos, and a JPG with the wrong name', async ({ page }) => {
  const alert = page.locator('main').getByRole('alert'),
    whole = heic(made);
  await open(page, 'heic-to-jpg');
  await put(page, { ...whole, name: 'text.heic', buffer: Buffer.from('this is not a photo at all') });
  await page.getByRole('button', { name: 'Convert to JPG' }).click();
  await expect(alert).toContainText('is damaged, or is not a HEIC photo');
  await open(page, 'heic-to-jpg');
  await put(page, { ...whole, name: 'cut.heic', buffer: whole.buffer.subarray(0, 900) });
  await page.getByRole('button', { name: 'Convert to JPG' }).click();
  await expect(alert).toContainText('cut.heic');
  await open(page, 'heic-to-jpg');
  await put(page, { ...(await photo(page, 'image/jpeg', 300, 200)), name: 'renamed.heic' });
  await convert(page);
  expect((await look(page, (await saveFile(page)).data)).size).toEqual([300, 200]);
});
test('other picture tools point to HEIC to JPG', async ({ page }) => {
  await open(page, 'image-compressor');
  await put(page, heic(made));
  await page.getByRole('button', { name: 'Compress pictures' }).click();
  await expect(
    page
      .locator('main')
      .getByRole('link', { name: /HEIC to JPG/ })
      .first(),
  ).toBeVisible();
});
for (const name of real)
  test(`real photo ${name}`, async ({ page }) => {
    await open(page, 'heic-to-jpg');
    await put(page, heic(name));
    await convert(page);
    const f = await saveFile(page),
      block = details(f.data);
    if (block) expect(photoDetails(block, true).hadLocation).toBe(false);
    expect((await look(page, f.data)).size[0]).toBeGreaterThan(500);
  });
