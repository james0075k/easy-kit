import { postFile } from '../../lib/api.ts';
import { baseName, formatBytes } from '../../lib/files.ts';
import { UserError, type Option, type Values } from '../options.ts';
import {
  PDF,
  copyPages,
  drawPage,
  embedPicture,
  imageStamp,
  lib,
  load,
  parseRanges,
  placer,
  save,
  textStamp,
  toBlob,
  view,
} from './pdf-core.ts';
import { heicFiles, heicToJpg, locationOption } from './heic.ts';
import type { PDFDocument, PDFImage, PDFRawStream as RawStream } from '@cantoo/pdf-lib';
import type { Ctx, FileEngine } from './types.ts';

const pdf = { accept: '.pdf,application/pdf', noun: 'PDF' };
const num = (x: unknown, d: number, lo: number, hi: number) => {
  const n = Number(x);
  return Number.isFinite(n) && x !== '' ? Math.min(hi, Math.max(lo, n)) : d;
};
const pagesOption: Option = {
  id: 'pages',
  label: 'Pages',
  type: 'text',
  default: '',
  placeholder: 'All pages',
  hint: 'Leave empty for all, or write 1-3, 5',
};
const chosen = (s: unknown, total: number) =>
  String(s).trim()
    ? [...new Set(parseRanges(String(s), total).flat())]
    : Array.from({ length: total }, (_, i) => i);

/** Undoes the row filters that PNG-style compression adds before Flate. */
function unfilter(d: Uint8Array, w: number, h: number, bpp: number) {
  const row = w * bpp,
    out = new Uint8Array(row * h);
  for (let y = 0, i = 0; y < h; y++) {
    const f = d[i++],
      o = y * row;
    for (let x = 0; x < row; x++, i++) {
      const a = x >= bpp ? out[o + x - bpp] : 0,
        b = y ? out[o + x - row] : 0,
        c = x >= bpp && y ? out[o + x - row - bpp] : 0;
      let p = 0;
      if (f === 1) p = a;
      else if (f === 2) p = b;
      else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) {
        const q = a + b - c,
          pa = Math.abs(q - a),
          pb = Math.abs(q - b),
          pc = Math.abs(q - c);
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[o + x] = d[i] + p;
    }
  }
  return out;
}
async function compress(file: File, level: string, ctx: Ctx, step: (f: number) => void) {
  const { PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream, decodePDFRawStream } = await lib();
  const doc = await load(file),
    c = doc.context,
    N = (s: string) => PDFName.of(s);
  const [side, q] = { light: [2400, 0.82], medium: [1600, 0.68], strong: [1000, 0.5] }[level] as [
    number,
    number,
  ];
  const images = c
    .enumerateIndirectObjects()
    .filter(
      (e): e is [(typeof e)[0], RawStream] =>
        e[1] instanceof PDFRawStream && e[1].dict.get(N('Subtype')) === N('Image'),
    );
  let done = 0;
  for (const [ref, s] of images) {
    step(++done / (images.length + 1));
    const d = s.dict;
    // Masks and unusual colour setups are left alone, so nothing changes colour.
    if (d.has(N('ImageMask')) || d.has(N('Decode')) || s.contents.length < 20_000) continue;
    const w = d.lookupMaybe(N('Width'), PDFNumber)?.asNumber() ?? 0,
      h = d.lookupMaybe(N('Height'), PDFNumber)?.asNumber() ?? 0;
    let cs = d.lookup(N('ColorSpace')),
      parts = 0;
    if (cs instanceof PDFArray && cs.lookup(0) === N('ICCBased')) {
      const icc = cs.lookup(1);
      if (icc instanceof PDFRawStream) parts = icc.dict.lookupMaybe(N('N'), PDFNumber)?.asNumber() ?? 0;
      cs = undefined;
    }
    if (cs === N('DeviceRGB')) parts = 3;
    if (cs === N('DeviceGray')) parts = 1;
    if (parts !== 1 && parts !== 3) continue;
    let filter = d.lookup(N('Filter'));
    if (filter instanceof PDFArray) filter = filter.size() === 1 ? filter.lookup(0) : undefined;
    try {
      let src: ImageBitmap;
      if (filter === N('DCTDecode'))
        src = await createImageBitmap(new Blob([s.contents as BlobPart], { type: 'image/jpeg' }));
      else if (
        filter === N('FlateDecode') &&
        d.lookupMaybe(N('BitsPerComponent'), PDFNumber)?.asNumber() === 8
      ) {
        let parms = d.lookup(N('DecodeParms'));
        if (parms instanceof PDFArray) parms = parms.lookup(0);
        const pred =
          parms instanceof PDFDict ? (parms.lookupMaybe(N('Predictor'), PDFNumber)?.asNumber() ?? 1) : 1;
        if (pred === 2) continue;
        const raw = decodePDFRawStream(
          PDFRawStream.of(c.obj({ Filter: 'FlateDecode' }) as never, s.contents),
        ).decode();
        const px = pred >= 10 ? unfilter(raw, w, h, parts) : raw;
        if (px.length < w * h * parts) continue;
        const rgba = new Uint8ClampedArray(w * h * 4);
        for (let i = 0, j = 0; i < w * h; i++) {
          rgba[i * 4] = px[j];
          rgba[i * 4 + 1] = px[j + (parts > 1 ? 1 : 0)];
          rgba[i * 4 + 2] = px[j + (parts > 1 ? 2 : 0)];
          rgba[i * 4 + 3] = 255;
          j += parts;
        }
        src = await createImageBitmap(new ImageData(rgba, w, h));
      } else continue;
      const k = Math.min(1, side / Math.max(src.width, src.height));
      const cv = Object.assign(document.createElement('canvas'), {
        width: Math.round(src.width * k),
        height: Math.round(src.height * k),
      });
      const g = cv.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, cv.width, cv.height);
      src.close();
      const jpg = new Uint8Array(await (await toBlob(cv, 'image/jpeg', q)).arrayBuffer());
      if (jpg.length > s.contents.length * 0.92) continue;
      const nd = d.clone(c);
      nd.set(N('Width'), PDFNumber.of(cv.width));
      nd.set(N('Height'), PDFNumber.of(cv.height));
      nd.set(N('ColorSpace'), N('DeviceRGB'));
      nd.set(N('BitsPerComponent'), PDFNumber.of(8));
      nd.set(N('Filter'), N('DCTDecode'));
      nd.delete(N('DecodeParms'));
      c.assign(ref, PDFRawStream.of(nd, jpg));
    } catch {
      /* one odd picture should not stop the rest */
    }
  }
  const out = await save(doc);
  if (out.size >= file.size) {
    ctx.note(`${file.name} is already as small as this tool can make it, so you get the original back.`);
    return file as Blob;
  }
  ctx.note(
    `${file.name}: ${formatBytes(file.size)} down to ${formatBytes(out.size)}, ${Math.round((1 - out.size / file.size) * 100)}% smaller.`,
  );
  return out;
}

const each = async (
  files: File[],
  ctx: Ctx,
  suffix: string,
  f: (file: File, step: (x: number) => void, i: number) => Promise<Blob>,
) => {
  const out = [];
  for (let i = 0; i < files.length; i++)
    out.push({
      name: `${baseName(files[i].name)}${suffix}`,
      blob: await f(files[i], (x) => ctx.progress((i + x) / files.length), i),
    });
  return out;
};
const onServer =
  (
    path: string,
    suffix: string,
    fields?: (v: Record<string, unknown>) => Record<string, string>,
  ): FileEngine['run'] =>
  (files, v, ctx) => {
    return each(files, ctx, suffix, (f, _, i) => {
      ctx.progress(
        -1,
        `Working on our server${files.length > 1 ? `, file ${i + 1} of ${files.length}` : ''}`,
      );
      return postFile(path, f, fields?.(v), ctx.signal);
    });
  };
const office = (accept: string, noun: string): FileEngine => ({
  accept,
  noun,
  multiple: true,
  action: 'Convert to PDF',
  run: onServer('/v1/convert/office-to-pdf', '.pdf'),
});

const pictureOptions: Option[] = [
  {
    id: 'size',
    label: 'Page size',
    type: 'select',
    default: 'a4',
    choices: [
      ['a4', 'A4'],
      ['letter', 'US Letter'],
      ['fit', 'Same as each picture'],
    ],
  },
  {
    id: 'turn',
    label: 'Direction',
    type: 'select',
    default: 'auto',
    choices: [
      ['auto', 'Match each picture'],
      ['p', 'Portrait'],
      ['l', 'Landscape'],
    ],
    showIf: (v) => v.size !== 'fit',
  },
  {
    id: 'margin',
    label: 'Margin',
    type: 'select',
    default: '24',
    choices: [
      ['0', 'None'],
      ['24', 'Small'],
      ['56', 'Large'],
    ],
  },
];
/** One picture on each page. `each` opens the files and passes every picture on. */
const fromPictures = (
  accept: string,
  noun: string,
  more: Option[],
  each: (doc: PDFDocument, files: File[], v: Values, ctx: Ctx, add: (img: PDFImage) => void) => Promise<void>,
): FileEngine => ({
  accept,
  noun,
  multiple: true,
  action: 'Make PDF',
  options: [...pictureOptions, ...more],
  run: async (files, v, ctx) => {
    const { PDFDocument } = await lib(),
      doc = await PDFDocument.create(),
      m = Number(v.margin);
    const add = (img: PDFImage) => {
      let [w, h] =
        v.size === 'a4'
          ? [595.28, 841.89]
          : v.size === 'letter'
            ? [612, 792]
            : [img.width * 0.75 + m * 2, img.height * 0.75 + m * 2];
      if (v.size !== 'fit' && (v.turn === 'l' || (v.turn === 'auto' && img.width > img.height)))
        [w, h] = [h, w];
      const k = Math.min((w - m * 2) / img.width, (h - m * 2) / img.height),
        iw = img.width * k,
        ih = img.height * k;
      doc.addPage([w, h]).drawImage(img, { x: (w - iw) / 2, y: (h - ih) / 2, width: iw, height: ih });
    };
    await each(doc, files, v, ctx, add);
    return [
      { name: files.length > 1 ? 'pictures.pdf' : `${baseName(files[0].name)}.pdf`, blob: await save(doc) },
    ];
  },
});
export const pdfEngines: Record<string, FileEngine> = {
  'merge-pdf': {
    ...pdf,
    multiple: true,
    min: 2,
    action: 'Merge PDFs',
    run: async (files, _, ctx) => {
      const sources = [];
      for (const [i, f] of files.entries()) {
        const doc = await load(f);
        sources.push({ doc, pages: doc.getPageIndices() });
        ctx.progress((i + 1) / (files.length + 1));
      }
      return [{ name: 'merged.pdf', blob: await save(await copyPages(sources)) }];
    },
  },
  'split-pdf': {
    ...pdf,
    action: 'Split PDF',
    options: [
      {
        id: 'mode',
        label: 'Split into',
        type: 'select',
        default: 'each',
        choices: [
          ['each', 'Single pages'],
          ['every', 'Parts of a fixed size'],
          ['ranges', 'Ranges I choose'],
        ],
      },
      {
        id: 'size',
        label: 'Pages in each part',
        type: 'number',
        default: 2,
        min: 1,
        step: 1,
        showIf: (v) => v.mode === 'every',
      },
      {
        id: 'ranges',
        label: 'Ranges',
        type: 'text',
        default: '',
        placeholder: '1-3, 4-6, 9',
        hint: 'Each range becomes its own PDF',
        showIf: (v) => v.mode === 'ranges',
      },
    ],
    run: async ([file], v, ctx) => {
      const doc = await load(file),
        n = doc.getPageCount(),
        size = v.mode === 'every' ? Math.floor(num(v.size, 2, 1, n)) : 1;
      const parts =
        v.mode === 'ranges'
          ? parseRanges(String(v.ranges), n)
          : Array.from({ length: Math.ceil(n / size) }, (_, i) =>
              Array.from({ length: Math.min(size, n - i * size) }, (_, j) => i * size + j),
            );
      const out = [];
      for (const [i, pages] of parts.entries()) {
        const a = pages[0] + 1,
          b = pages[pages.length - 1] + 1;
        out.push({
          name: `${baseName(file.name)}-${a === b ? `page-${a}` : `pages-${a}-${b}`}.pdf`,
          blob: await save(await copyPages([{ doc, pages }])),
        });
        ctx.progress((i + 1) / parts.length);
      }
      return out;
    },
  },
  'compress-pdf': {
    ...pdf,
    multiple: true,
    action: 'Compress PDF',
    options: [
      {
        id: 'level',
        label: 'Compression',
        type: 'select',
        default: 'medium',
        choices: [
          ['light', 'Light, best quality'],
          ['medium', 'Medium, good for sharing'],
          ['strong', 'Strong, smallest file'],
        ],
      },
    ],
    run: (files, v, ctx) =>
      each(files, ctx, '-compressed.pdf', (f, step) => compress(f, String(v.level), ctx, step)),
  },
  'repair-pdf': { ...pdf, action: 'Repair PDF', run: onServer('/v1/pdf/repair', '-repaired.pdf') },
  'ocr-pdf': {
    ...pdf,
    action: 'Make it searchable',
    options: [
      {
        id: 'lang',
        label: 'Language on the page',
        type: 'select',
        default: 'eng',
        choices: [
          ['eng', 'English'],
          ['nep', 'Nepali'],
          ['hin', 'Hindi'],
          ['ben', 'Bengali'],
          ['spa', 'Spanish'],
          ['fra', 'French'],
          ['deu', 'German'],
          ['por', 'Portuguese'],
        ],
      },
    ],
    run: onServer('/v1/pdf/ocr', '-searchable.pdf', (v) => ({ lang: String(v.lang) })),
  },
  'pdf-to-pdfa': { ...pdf, action: 'Convert to PDF/A', run: onServer('/v1/pdf/pdfa', '-pdfa.pdf') },
  'word-to-pdf': office('.doc,.docx,.odt,.rtf', 'Word document'),
  'powerpoint-to-pdf': office('.ppt,.pptx,.odp', 'PowerPoint file'),
  'excel-to-pdf': office('.xls,.xlsx,.ods', 'Excel file'),
  'jpg-to-pdf': fromPictures(
    'image/jpeg,image/png,image/webp,image/gif,image/bmp',
    'picture',
    [],
    async (doc, files, _v, ctx, add) => {
      for (const [i, f] of files.entries()) {
        add(await embedPicture(doc, f));
        ctx.progress((i + 1) / files.length);
      }
    },
  ),
  'heic-to-pdf': fromPictures(heicFiles, 'HEIC photo', [locationOption], (doc, files, v, ctx, add) =>
    heicToJpg(files, { quality: 0.9, removePlace: v.place !== false }, ctx, async (jpg) =>
      add(await doc.embedJpg(jpg)),
    ),
  ),
  'pdf-to-jpg': {
    ...pdf,
    action: 'Convert pages',
    options: [
      {
        id: 'type',
        label: 'Format',
        type: 'select',
        default: 'jpeg',
        choices: [
          ['jpeg', 'JPG'],
          ['png', 'PNG'],
        ],
      },
      {
        id: 'dpi',
        label: 'Quality',
        type: 'select',
        default: '150',
        choices: [
          ['96', 'Screen (96 dpi)'],
          ['150', 'Good (150 dpi)'],
          ['300', 'Print (300 dpi)'],
        ],
      },
      pagesOption,
    ],
    run: async ([file], v, ctx) => {
      const doc = await view(file);
      try {
        const pages = chosen(v.pages, doc.numPages),
          pad = String(doc.numPages).length,
          out = [];
        for (const [i, p] of pages.entries()) {
          const c = await drawPage(await doc.getPage(p + 1), Number(v.dpi) / 72);
          out.push({
            name: `${baseName(file.name)}-${String(p + 1).padStart(pad, '0')}.${v.type === 'png' ? 'png' : 'jpg'}`,
            blob: await toBlob(c, `image/${v.type}`, 0.9),
          });
          c.width = 0;
          ctx.progress((i + 1) / pages.length);
        }
        return out;
      } finally {
        void doc.loadingTask.destroy();
      }
    },
  },
  'pdf-to-word': {
    ...pdf,
    action: 'Convert to Word',
    options: [
      {
        id: 'as',
        label: 'Keep',
        type: 'select',
        default: 'layout',
        choices: [
          ['layout', 'The layout, tables and pictures'],
          ['text', 'Only the text, for easy editing'],
        ],
      },
    ],
    run: async ([file], v, ctx) =>
      withText(file, async (doc, t) => {
        const name = `${baseName(file.name)}.docx`;
        if (v.as === 'text') {
          const blocks = await t.documentBlocks(doc, ctx.progress);
          needText(blocks.flat().length);
          return [{ name, blob: await (await import('./office.ts')).wordDocument(blocks) }];
        }
        const r = await (await import('./word-layout.ts')).layoutToWord(doc, ctx.progress);
        needText(r.letters);
        if (r.scans.length)
          ctx.note(
            `${r.scans.length === 1 ? `Page ${r.scans[0]} is a scan` : `${r.scans.length} pages are scans`} with hidden text. You get that text, without the picture of the page.`,
          );
        if (r.lost)
          ctx.note(
            `${r.lost === 1 ? 'One letter has' : `${r.lost.toLocaleString('en-GB')} letters have`} no text in this PDF, so ${r.lost === 1 ? 'it is' : 'they are'} missing from the Word file. This is common in Nepali and Hindi files. Please check the words.`,
          );
        return [{ name, blob: r.blob }];
      }),
  },
  'pdf-to-markdown': {
    ...pdf,
    action: 'Convert to Markdown',
    run: async ([file], _, ctx) =>
      withText(file, async (doc, t) => {
        const blocks = await t.documentBlocks(doc, ctx.progress);
        needText(blocks.flat().length);
        return [
          {
            name: `${baseName(file.name)}.md`,
            blob: new Blob([t.toMarkdown(blocks)], { type: 'text/markdown' }),
          },
        ];
      }),
  },
  'pdf-to-excel': {
    ...pdf,
    action: 'Convert to Excel',
    options: [{ id: 'one', label: 'Put every page on one sheet', type: 'checkbox', default: false }],
    run: async ([file], v, ctx) =>
      withText(file, async (doc, t) => {
        const pages = await t.documentTables(doc, ctx.progress);
        needText(pages.flat().length);
        const sheets = v.one
          ? [{ name: 'All pages', rows: pages.flat() }]
          : pages.map((rows, i) => ({ name: `Page ${i + 1}`, rows }));
        return [
          { name: `${baseName(file.name)}.xlsx`, blob: (await import('./office.ts')).workbook(sheets) },
        ];
      }),
  },
  'pdf-to-powerpoint': {
    ...pdf,
    action: 'Convert to PowerPoint',
    options: [
      {
        id: 'mode',
        label: 'Slides as',
        type: 'select',
        default: 'picture',
        choices: [
          ['picture', 'Pictures, exact look'],
          ['text', 'Editable text'],
        ],
      },
    ],
    run: async ([file], v, ctx) =>
      withText(file, async (doc, t) => {
        const pages = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const p = await doc.getPage(i),
            vp = p.getViewport({ scale: 1 });
          if (v.mode === 'text')
            pages.push({ width: vp.width, height: vp.height, lines: await t.pageLines(p) });
          else {
            const c = await drawPage(p, 2);
            pages.push({ width: vp.width, height: vp.height, image: c.toDataURL('image/jpeg', 0.88) });
            c.width = 0;
          }
          ctx.progress(i / (doc.numPages + 1));
        }
        if (v.mode === 'text') needText(pages.some((p) => p.lines?.length) ? 1 : 0);
        return [
          { name: `${baseName(file.name)}.pptx`, blob: await (await import('./office.ts')).slides(pages) },
        ];
      }),
  },
  'add-page-numbers': {
    ...pdf,
    multiple: true,
    action: 'Add page numbers',
    options: [
      {
        id: 'pos',
        label: 'Position',
        type: 'select',
        default: 'bc',
        choices: [
          ['bl', 'Bottom left'],
          ['bc', 'Bottom centre'],
          ['br', 'Bottom right'],
          ['tl', 'Top left'],
          ['tc', 'Top centre'],
          ['tr', 'Top right'],
        ],
      },
      {
        id: 'style',
        label: 'Style',
        type: 'select',
        default: '{n}',
        choices: [
          ['{n}', '1'],
          ['{n} / {t}', '1 / 10'],
          ['Page {n}', 'Page 1'],
          ['Page {n} of {t}', 'Page 1 of 10'],
        ],
      },
      { id: 'start', label: 'Start at', type: 'number', default: 1, step: 1 },
      { id: 'size', label: 'Text size', type: 'number', default: 11, min: 6, max: 48, step: 1, unit: 'pt' },
      { id: 'color', label: 'Colour', type: 'color', default: '#222222' },
      { id: 'skip', label: 'Leave the first page blank', type: 'checkbox', default: false },
    ],
    run: (files, v, ctx) =>
      each(files, ctx, '-numbered.pdf', async (f) => {
        const doc = await load(f),
          pages = doc.getPages(),
          start = Math.round(num(v.start, 1, -1e6, 1e6)),
          size = num(v.size, 11, 6, 48),
          m = 28,
          pos = String(v.pos);
        const skip = v.skip ? 1 : 0,
          total = start + pages.length - skip - 1;
        for (const [i, page] of pages.entries()) {
          if (i < skip) continue;
          const s = await textStamp(
              doc,
              String(v.style)
                .replace('{n}', String(start + i - skip))
                .replace('{t}', String(total)),
              { size, color: String(v.color) },
            ),
            p = placer(page);
          s.draw(
            page,
            pos[1] === 'l' ? m : pos[1] === 'r' ? p.width - m - s.width : (p.width - s.width) / 2,
            pos[0] === 'b' ? m - 6 : p.height - m - s.height + 6,
          );
        }
        return save(doc);
      }),
  },
  'add-watermark': {
    ...pdf,
    multiple: true,
    action: 'Add watermark',
    options: [
      {
        id: 'kind',
        label: 'Watermark',
        type: 'select',
        default: 'text',
        choices: [
          ['text', 'Text'],
          ['image', 'Picture'],
        ],
      },
      { id: 'text', label: 'Text', type: 'text', default: 'CONFIDENTIAL', showIf: (v) => v.kind === 'text' },
      { id: 'image', label: 'Picture', type: 'image', default: '', showIf: (v) => v.kind === 'image' },
      { id: 'color', label: 'Colour', type: 'color', default: '#c02f3a', showIf: (v) => v.kind === 'text' },
      { id: 'width', label: 'Width', type: 'range', default: 60, min: 10, max: 100, unit: '% of page' },
      { id: 'opacity', label: 'Strength', type: 'range', default: 25, min: 5, max: 100, unit: '%' },
      { id: 'angle', label: 'Angle', type: 'range', default: 45, min: -90, max: 90, step: 5, unit: '°' },
      { id: 'tile', label: 'Repeat across the page', type: 'checkbox', default: false },
      pagesOption,
    ],
    run: async (files, v, ctx) => {
      if (v.kind === 'text' && !String(v.text).trim()) throw new UserError('Type the watermark text first.');
      if (v.kind === 'image' && !v.image) throw new UserError('Choose a picture for the watermark first.');
      return each(files, ctx, '-watermarked.pdf', async (f) => {
        const doc = await load(f),
          all = doc.getPages();
        const img =
          v.kind === 'image' ? await embedPicture(doc, await (await fetch(String(v.image))).blob()) : null;
        const unit = img
          ? await imageStamp(doc, img, 100, (100 * img.height) / img.width)
          : await textStamp(doc, String(v.text), { size: 40, color: String(v.color), bold: true });
        for (const i of chosen(v.pages, all.length)) {
          const page = all[i],
            p = placer(page),
            a = (Number(v.angle) * Math.PI) / 180;
          const w = (p.width * num(v.width, 60, 10, 100)) / 100 / (v.tile ? 2.5 : 1),
            k = w / unit.width;
          const s = img
            ? await imageStamp(doc, img, w, unit.height * k)
            : await textStamp(doc, String(v.text), { size: 40 * k, color: String(v.color), bold: true });
          const put = (cx: number, cy: number) =>
            s.draw(
              page,
              cx - (Math.cos(a) * s.width) / 2 + (Math.sin(a) * s.height) / 2,
              cy - (Math.sin(a) * s.width) / 2 - (Math.cos(a) * s.height) / 2,
              { opacity: Number(v.opacity) / 100, angle: Number(v.angle) },
            );
          if (!v.tile) put(p.width / 2, p.height / 2);
          else {
            const gx = s.width * 1.25,
              gy = Math.max(s.height * 2.5, s.width * 0.8);
            for (let y = gy / 2, r = 0; y < p.height + gy / 2; y += gy, r++)
              for (let x = r % 2 ? 0 : gx / 2; x < p.width + gx / 2; x += gx) put(x, y);
          }
        }
        return save(doc);
      });
    },
  },
  'unlock-pdf': {
    ...pdf,
    action: 'Unlock PDF',
    options: [{ id: 'pw', label: 'Password', type: 'password', default: '' }],
    run: async ([file], v) => {
      const doc = await load(file, String(v.pw));
      if (!doc.isEncrypted && !v.pw)
        throw new UserError('This PDF has no password, so there is nothing to unlock.');
      return [
        {
          name: `${baseName(file.name)}-unlocked.pdf`,
          blob: await save(await copyPages([{ doc, pages: doc.getPageIndices() }])),
        },
      ];
    },
  },
  'protect-pdf': {
    ...pdf,
    multiple: true,
    action: 'Protect PDF',
    options: [
      {
        id: 'pw',
        label: 'Password',
        type: 'password',
        default: '',
        hint: 'Keep it safe. We never see it and cannot recover it.',
      },
      { id: 'pw2', label: 'Type it again', type: 'password', default: '' },
      { id: 'print', label: 'Allow printing', type: 'checkbox', default: true },
      { id: 'copy', label: 'Allow copying text', type: 'checkbox', default: true },
    ],
    run: async (files, v, ctx) => {
      const pw = String(v.pw);
      if (pw.length < 4) throw new UserError('Use a password of at least 4 characters.');
      if (pw !== v.pw2) throw new UserError('The two passwords do not match.');
      return each(files, ctx, '-protected.pdf', async (f) => {
        const doc = await load(f),
          owner = [...crypto.getRandomValues(new Uint8Array(18))].map((b) => b.toString(36)).join('');
        doc.encrypt({
          userPassword: pw,
          ownerPassword: owner,
          permissions: {
            printing: v.print ? 'highResolution' : false,
            copying: !!v.copy,
            modifying: false,
            annotating: false,
            fillingForms: true,
            contentAccessibility: true,
            documentAssembly: false,
          },
        });
        return save(doc, false);
      });
    },
  },
};
const needText = (n: number) => {
  if (!n) throw new UserError('This PDF has no text in it. It is probably a scan.', 'ocr-pdf');
};
async function withText<T>(
  file: File,
  f: (doc: Awaited<ReturnType<typeof view>>, t: typeof import('./pdf-text.ts')) => Promise<T>,
): Promise<T> {
  const [doc, t] = await Promise.all([view(file), import('./pdf-text.ts')]);
  try {
    return await f(doc, t);
  } finally {
    void doc.loadingTask.destroy();
  }
}
export { PDF };
