import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { PDFDocument, PDFName, PDFString, StandardFonts, degrees, rgb } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export type Up = { name: string; mimeType: string; buffer: Buffer };
/** Three pages with text. Page 1 links to page 2, which is how hidden pages can leak into other files. */
export async function samplePdf(tag = 'Alpha', photo?: Buffer): Promise<Up> {
  const d = await PDFDocument.create(),
    f = await d.embedFont(StandardFonts.Helvetica),
    b = await d.embedFont(StandardFonts.HelveticaBold);
  for (let i = 1; i <= 3; i++) {
    const p = d.addPage([400, 600]);
    p.drawText(`${tag} heading ${i}`, { x: 40, y: 540, size: 24, font: b });
    p.drawText(`${tag} body text on page ${i} with secret${i}`, { x: 40, y: 500, size: 11, font: f });
    [
      ['Item', 'Price'],
      ['Tea', '60'],
      ['Cake', '120'],
    ].forEach(([x, y], r) => {
      p.drawText(x, { x: 40, y: 440 - r * 18, size: 11, font: f });
      p.drawText(y, { x: 200, y: 440 - r * 18, size: 11, font: f });
    });
    if (photo) p.drawImage(await d.embedJpg(photo), { x: 40, y: 60, width: 300, height: 300 });
  }
  const [one, two] = d.getPages();
  one.node.set(
    PDFName.of('Annots'),
    d.context.obj([
      d.context.register(
        d.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [40, 490, 200, 510],
          Dest: [two.ref, PDFName.of('Fit')],
          Contents: PDFString.of('go'),
        }),
      ),
    ]),
  );
  return { name: `${tag}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) };
}
export async function formPdf(): Promise<Up> {
  const d = await PDFDocument.create(),
    p = d.addPage([400, 400]),
    t = d.getForm().createTextField('Full name');
  t.addToPage(p, { x: 40, y: 300, width: 200, height: 22 });
  d.getForm().createCheckBox('Agree').addToPage(p, { x: 40, y: 260, width: 14, height: 14 });
  return { name: 'form.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) };
}
export async function turnedPdf(): Promise<Up> {
  const d = await PDFDocument.create();
  for (const a of [0, 90, 180, 270]) {
    const p = d.addPage([400, 600]);
    p.setRotation(degrees(a));
    p.drawRectangle({ x: 0, y: 0, width: 400, height: 600, color: rgb(0.95, 0.95, 0.95) });
  }
  return { name: 'turned.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) };
}
export const put = (page: Page, files: Up | Up[]) =>
  page.locator('main input[type=file]').first().setInputFiles(files);
export async function saveFile(
  page: Page,
  name = /^(Download|Download all as ZIP)$/,
): Promise<{ name: string; data: Buffer }> {
  const [d] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name }).first().click(),
  ]);
  return { name: d.suggestedFilename(), data: await readFile(await d.path()) };
}
export interface Read {
  pages: string[];
  sizes: [number, number][];
  places: { str: string; x: number; y: number }[][];
}
export async function readPdf(data: Buffer, password?: string): Promise<Read> {
  const task = getDocument({ data: new Uint8Array(data), password, verbosity: 0 }),
    d = await task.promise,
    out: Read = { pages: [], sizes: [], places: [] };
  for (let i = 1; i <= d.numPages; i++) {
    const p = await d.getPage(i),
      v = p.getViewport({ scale: 1 }),
      items = (await p.getTextContent()).items.filter((x) => 'str' in x);
    out.pages.push(items.map((x) => x.str).join(' '));
    out.sizes.push([Math.round(v.width), Math.round(v.height)]);
    out.places.push(
      items.map((x) => {
        const [a, b] = v.convertToViewportPoint(x.transform[4], x.transform[5]);
        return { str: x.str, x: a, y: b };
      }),
    );
  }
  await task.destroy();
  return out;
}
/** A busy picture, made in the browser so that the tests need no image library. */
export async function photo(page: Page, type = 'image/jpeg', w = 1200, h = 900): Promise<Up> {
  const b64 = await page.evaluate(
    ([type, w, h]) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d')!;
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = `hsl(${(i * 37) % 360} 70% 50%)`;
        g.fillRect((i * 97) % w, (i * 61) % h, 60, 40);
      }
      return c.toDataURL(type, 0.95).split(',')[1];
    },
    [type, w, h] as const,
  );
  return {
    name: `photo.${type.split('/')[1].replace('jpeg', 'jpg')}`,
    mimeType: type,
    buffer: Buffer.from(b64, 'base64'),
  };
}
export const ready = (page: Page) =>
  expect(page.getByRole('heading', { name: /ready$/ })).toBeVisible({ timeout: 30_000 });
