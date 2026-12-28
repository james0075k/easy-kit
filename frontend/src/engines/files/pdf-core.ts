import { UserError } from '../options.ts';
import { site } from '../../site.config.ts';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { PDFDocument, PDFFont, PDFImage, PDFObject, PDFPage, PDFRef } from '@cantoo/pdf-lib';

export const PDF = 'application/pdf';
export const lib = () => import('@cantoo/pdf-lib');
const locked = () =>
  new UserError(
    'This PDF is locked with a password. Unlock it first, then come back with the unlocked file.',
    'unlock-pdf',
  );
const broken = () => new UserError('This PDF could not be read. It may be damaged.', 'repair-pdf');

/** Opens a PDF for changing. */
export async function load(file: Blob, password?: string): Promise<PDFDocument> {
  const { PDFDocument } = await lib();
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    return await PDFDocument.load(bytes, { password, updateMetadata: false });
  } catch (e) {
    if (/encrypt|password/i.test((e as Error).message))
      throw password === undefined ? locked() : new UserError('That password does not open this PDF.');
    throw broken();
  }
}
export async function save(doc: PDFDocument, objectStreams = true): Promise<Blob> {
  doc.setProducer(site.name);
  return new Blob([(await doc.save({ useObjectStreams: objectStreams })) as BlobPart], { type: PDF });
}

/** Opens a PDF for reading and drawing. Call destroy() on the result when done. */
export async function view(file: Blob): Promise<PDFDocumentProxy> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/',
    iccUrl: '/pdfjs/iccs/',
    // Without this, pdf.js hides the font names, which are how we know what is bold or italic.
    fontExtraProperties: true,
  });
  try {
    return await task.promise;
  } catch (e) {
    throw (e as Error).name === 'PasswordException' ? locked() : broken();
  }
}
export async function drawPage(
  page: PDFPageProxy,
  scale: number,
  canvas = document.createElement('canvas'),
): Promise<HTMLCanvasElement> {
  let vp = page.getViewport({ scale });
  // Phones cannot allocate very large canvases, so cap the area at 32 megapixels.
  const area = vp.width * vp.height;
  if (area > 32e6) vp = page.getViewport({ scale: scale * Math.sqrt(32e6 / area) });
  canvas.width = Math.ceil(vp.width);
  canvas.height = Math.ceil(vp.height);
  await page.render({ canvas, viewport: vp }).promise;
  return canvas;
}
export const toBlob = (c: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((ok, no) =>
    c.toBlob(
      (b) => {
        if (!b) no(new UserError('This picture is too large for your browser to handle.'));
        else if (b.type !== type)
          no(
            new UserError(
              `This browser cannot save ${type.split('/')[1].toUpperCase()} files. Try Chrome, Edge or Firefox.`,
            ),
          );
        else ok(b);
      },
      type,
      quality,
    ),
  );

/** Reads "1-3, 5, 8-" as page indexes, in the order they are written. */
export function parseRanges(s: string, total: number): number[][] {
  const out = s
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = p.match(/^(\d*)\s*(-)?\s*(\d*)$/);
      if (!m || (!m[1] && !m[3]))
        throw new UserError(`“${p}” is not a page range. Write it like 1-3, 5, 8-10.`);
      const a = m[1] ? +m[1] : 1,
        b = m[2] ? (m[3] ? +m[3] : total) : a;
      if (a < 1 || b < 1 || a > total || b > total)
        throw new UserError(`“${p}” is outside this PDF, which has ${total} pages.`);
      return Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => (a <= b ? a + i : a - i) - 1);
    });
  if (!out.length) throw new UserError('Type which pages you want, such as 1-3, 5.');
  return out;
}

/**
 * Copies pages into a new file. A link on a kept page can point at a page that was left out, which would
 * silently carry the hidden page along. So stray pages are deleted, then everything nothing points to.
 */
export async function copyPages(sources: { doc: PDFDocument; pages: number[] }[]): Promise<PDFDocument> {
  const { PDFDocument } = await lib();
  const out = await PDFDocument.create();
  for (const { doc, pages } of sources) for (const p of await out.copyPages(doc, pages)) out.addPage(p);
  await sweep(out);
  return out;
}
export async function sweep(doc: PDFDocument) {
  const { PDFArray, PDFDict, PDFName, PDFRef, PDFStream } = await lib();
  const ctx = doc.context;
  const kept = new Set(doc.getPages().map((p) => p.ref.toString()));
  for (const [ref, obj] of ctx.enumerateIndirectObjects())
    if (
      obj instanceof PDFDict &&
      obj.get(PDFName.of('Type')) === PDFName.of('Page') &&
      !kept.has(ref.toString())
    )
      ctx.delete(ref);
  const seen = new Set<string>();
  const stack: (PDFObject | undefined)[] = [
    ctx.trailerInfo.Root,
    ctx.trailerInfo.Info,
    ctx.trailerInfo.Encrypt,
  ];
  while (stack.length) {
    const o = stack.pop();
    if (o instanceof PDFRef) {
      const k = (o as PDFRef).toString();
      if (!seen.has(k)) {
        seen.add(k);
        stack.push(ctx.lookup(o));
      }
    } else if (o instanceof PDFDict) stack.push(...o.values());
    else if (o instanceof PDFArray) stack.push(...o.asArray());
    else if (o instanceof PDFStream) stack.push(...o.dict.values());
  }
  for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref.toString())) ctx.delete(ref);
}

/** Works in the coordinates a reader sees (origin at the bottom left), whatever the page rotation is. */
export function placer(page: PDFPage) {
  const r = ((page.getRotation().angle % 360) + 360) % 360;
  const b = page.getCropBox();
  const side = r % 180 !== 0;
  return {
    width: side ? b.height : b.width,
    height: side ? b.width : b.height,
    angle: r,
    at(x: number, y: number) {
      const [px, py] =
        r === 90
          ? [b.width - y, x]
          : r === 180
            ? [b.width - x, b.height - y]
            : r === 270
              ? [y, b.height - x]
              : [x, y];
      return { x: b.x + px, y: b.y + py };
    },
  };
}

export interface Stamp {
  width: number;
  height: number;
  draw: (page: PDFPage, x: number, y: number, o?: { opacity?: number; angle?: number }) => void;
}
export const hexRgb = (h: string) =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

/** Text in any language. Latin text stays real text. Other scripts are drawn by the browser and placed as a sharp picture. */
export async function textStamp(
  doc: PDFDocument,
  text: string,
  o: { size: number; color: string; bold?: boolean; family?: string },
): Promise<Stamp> {
  const { StandardFonts, rgb, degrees } = await lib();
  const lines = text.split('\n'),
    lh = o.size * 1.2;
  const place = (page: PDFPage, x: number, y: number, angle: number) => {
    const p = placer(page),
      a = (angle * Math.PI) / 180;
    return {
      p,
      off: (dx: number, dy: number) =>
        p.at(x + dx * Math.cos(a) - dy * Math.sin(a), y + dx * Math.sin(a) + dy * Math.cos(a)),
      rot: degrees(p.angle + angle),
    };
  };
  // The built-in PDF fonts only hold these characters. Anything else would silently turn into blanks.
  if (!o.family && /^[\n\x20-\x7e\u00a0-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/.test(text)) {
    const cache = ((doc as PDFDocument & { stampFonts?: Record<string, PDFFont> }).stampFonts ??= {});
    const font = (cache[o.bold ? 'b' : 'n'] ??= await doc.embedFont(
      o.bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica,
    ));
    const height = lh * lines.length;
    return {
      width: Math.max(...lines.map((l) => font.widthOfTextAtSize(l, o.size))),
      height,
      draw: (page, x, y, d = {}) => {
        const { off, rot } = place(page, x, y, d.angle ?? 0);
        lines.forEach((l, i) =>
          page.drawText(l, {
            ...off(0, height - lh * i - o.size * 0.95),
            size: o.size,
            font,
            color: rgb(...hexRgb(o.color)),
            opacity: d.opacity,
            rotate: rot,
          }),
        );
      },
    };
  }
  const k = Math.min(6, 2400 / (o.size * 10)) || 4;
  const c = document.createElement('canvas'),
    g = c.getContext('2d')!;
  const css = `${o.bold ? '700' : '400'} ${o.size * k}px ${o.family ?? 'system-ui, "Noto Sans", sans-serif'}`;
  g.font = css;
  const h = o.size * 1.5;
  c.width = Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width)) + o.size * k * 0.4);
  c.height = Math.ceil(h * lines.length * k);
  g.font = css;
  g.fillStyle = o.color;
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, o.size * k * 0.1, (i + 0.5) * h * k));
  return imageStamp(
    doc,
    await doc.embedPng(await (await toBlob(c, 'image/png')).arrayBuffer()),
    c.width / k,
    c.height / k,
  );
}
export async function imageStamp(
  _doc: PDFDocument,
  img: PDFImage,
  width: number,
  height: number,
): Promise<Stamp> {
  const { degrees } = await lib();
  return {
    width,
    height,
    draw: (page, x, y, d = {}) => {
      const p = placer(page);
      page.drawImage(img, {
        ...p.at(x, y),
        width,
        height,
        opacity: d.opacity,
        rotate: degrees(p.angle + (d.angle ?? 0)),
      });
    },
  };
}
/** Any picture the browser can read, as JPG or PNG bytes that a PDF can hold. */
export async function embedPicture(doc: PDFDocument, file: Blob): Promise<PDFImage> {
  if (file.type === 'image/png') {
    try {
      return await doc.embedPng(await file.arrayBuffer());
    } catch {
      /* unusual PNG: redraw it below */
    }
  }
  const c = await pictureCanvas(file);
  const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const data = await (await toBlob(c, type, 0.92)).arrayBuffer();
  return type === 'image/png' ? doc.embedPng(data) : doc.embedJpg(data);
}
export async function pictureCanvas(file: Blob): Promise<HTMLCanvasElement> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    const name = (file as File).name ?? 'This file';
    if (/\.hei[cf]$/i.test(name))
      throw new UserError(
        'This tool cannot open HEIC photos in your browser. Turn the photo into a JPG first.',
        'heic-to-jpg',
      );
    throw new UserError(`“${name}” could not be opened as a picture.`);
  }
  const c = Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
  c.getContext('2d')!.drawImage(bmp, 0, 0);
  bmp.close();
  return c;
}
export type { PDFRef };
