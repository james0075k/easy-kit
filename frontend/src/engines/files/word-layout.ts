import type * as Docx from 'docx';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { drawPage, toBlob } from './pdf-core.ts';
import {
  edges,
  letterCount,
  readLayout,
  type Item,
  type Page,
  type Para,
  type Picture,
  type Run,
  type Side,
} from './pdf-layout.ts';

/** Word measures in twentieths of a point. */
const tw = (n: number) => Math.round(n * 20);
const hex = (c: string) => c.replace('#', '').toUpperCase();
interface Ready {
  data: Uint8Array;
  type: 'jpg' | 'png';
}

/** Sizes that stand out from the text most of the file is set in become headings. */
export function headings(pages: Page[]): (p: Para) => 1 | 2 | 3 | undefined {
  const weight = new Map<number, number>();
  const every = (i: Item): Para[] =>
    i.kind === 'p' ? [i] : i.kind === 'table' ? i.rows.flatMap((r) => r.cells.flatMap((c) => c.blocks)) : [];
  for (const p of pages.flatMap((q) =>
    q.bands.flatMap((b) => b.columns.flatMap((c) => c.items.flatMap(every))),
  )) {
    const k = Math.round(p.size * 2) / 2;
    weight.set(k, (weight.get(k) ?? 0) + p.runs.reduce((n, r) => n + r.text.length, 0));
  }
  const body = [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11;
  return (p) => {
    const n = p.runs.reduce((s, r) => s + r.text.length, 0),
      k = p.size / body;
    if (p.bullet || p.tabs.length || !n || n > 140) return undefined;
    return k > 1.6 ? 1 : k > 1.2 ? 2 : k > 1.08 && p.runs.every((r) => r.bold) ? 3 : undefined;
  };
}

/** Pictures come out of the PDF as they are. Parts that can't be taken out are photographed from the page. */
async function pictures(p: PDFPageProxy, list: Picture[]): Promise<Map<Picture, Ready>> {
  const out = new Map<Picture, Ready>();
  let sheet: HTMLCanvasElement | null = null;
  const zoom = 200 / 72;
  for (const x of list) {
    const c = document.createElement('canvas'),
      [l, t, r, b] = x.box;
    let clear = false;
    try {
      const img = x.source === undefined ? null : await taken(p, x.source);
      if (img) {
        const w = img.width,
          h = img.height,
          m = x.m!,
          // Keep the picture's own sharpness, up to what paper can show.
          k = Math.min(300 / 72, Math.max(w / Math.hypot(m[0], m[1]), h / Math.hypot(m[2], m[3])));
        c.width = Math.max(1, Math.round((r - l) * k));
        c.height = Math.max(1, Math.round((b - t) * k));
        const g = c.getContext('2d')!;
        // Pictures in a PDF are one unit high, counted from the bottom.
        g.setTransform(
          (m[0] * k) / w,
          (m[1] * k) / w,
          (-m[2] * k) / h,
          (-m[3] * k) / h,
          (m[4] + m[2] - l) * k,
          (m[5] + m[3] - t) * k,
        );
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0);
        clear = see(c);
      }
    } catch {
      c.width = 0;
    }
    if (!c.width || x.source === undefined) {
      sheet ??= await drawPage(p, zoom);
      const k = sheet.width / p.getViewport({ scale: 1 }).width;
      c.width = Math.max(1, Math.round((r - l) * k));
      c.height = Math.max(1, Math.round((b - t) * k));
      c.getContext('2d')!.drawImage(
        sheet,
        Math.round(l * k),
        Math.round(t * k),
        c.width,
        c.height,
        0,
        0,
        c.width,
        c.height,
      );
      clear = true; // Drawings have sharp edges, which JPG would blur.
    }
    const blob = await toBlob(c, clear ? 'image/png' : 'image/jpeg', 0.9);
    out.set(x, { data: new Uint8Array(await blob.arrayBuffer()), type: clear ? 'png' : 'jpg' });
    c.width = 0;
  }
  if (sheet) sheet.width = 0;
  return out;
}
interface Raw {
  width: number;
  height: number;
  bitmap?: ImageBitmap;
  kind?: number;
  data?: Uint8Array | Uint8ClampedArray;
}
async function taken(p: PDFPageProxy, source: unknown): Promise<ImageBitmap | HTMLCanvasElement | null> {
  const o =
    typeof source === 'string'
      ? await new Promise<Raw | null>((ok) => {
          const store = (source.startsWith('g_') ? p.commonObjs : p.objs) as {
            get: (id: string, f: (x: Raw | null) => void) => void;
          };
          store.get(source, ok);
        })
      : (source as Raw | null);
  if (o?.bitmap) return o.bitmap;
  if (!o?.data || (o.kind !== 2 && o.kind !== 3)) return null;
  const n = o.width * o.height,
    px = new Uint8ClampedArray(n * 4);
  if (o.kind === 3) px.set(o.data.subarray(0, n * 4));
  else
    for (let i = 0; i < n; i++) {
      px[i * 4] = o.data[i * 3];
      px[i * 4 + 1] = o.data[i * 3 + 1];
      px[i * 4 + 2] = o.data[i * 3 + 2];
      px[i * 4 + 3] = 255;
    }
  const c = Object.assign(document.createElement('canvas'), { width: o.width, height: o.height });
  c.getContext('2d')!.putImageData(new ImageData(px, o.width, o.height), 0, 0);
  return c;
}
/** True when any part of the picture can be seen through. */
function see(c: HTMLCanvasElement) {
  const w = Math.min(200, c.width),
    h = Math.min(200, c.height),
    s = Object.assign(document.createElement('canvas'), { width: w, height: h }),
    g = s.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(c, 0, 0, w, h);
  const d = g.getImageData(1, 1, Math.max(1, w - 2), Math.max(1, h - 2)).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
}

export async function layoutToWord(
  doc: PDFDocumentProxy,
  tick: (done: number) => void,
): Promise<{ blob: Blob; letters: number; scans: number[]; lost: number }> {
  const [d, { OPS }] = await Promise.all([import('docx'), import('pdfjs-dist')]);
  const pages: Page[] = [],
    ready = new Map<Picture, Ready>();
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i),
      page = await readLayout(p, OPS);
    pages.push(page);
    const all = [
      ...page.floats.map((f) => f.picture),
      ...page.bands.flatMap((b) =>
        b.columns.flatMap((c) => c.items.flatMap((x) => (x.kind === 'picture' ? [x.picture] : []))),
      ),
    ];
    if (all.length) for (const [k, v] of await pictures(p, all)) ready.set(k, v);
    p.cleanup();
    tick((i / doc.numPages) * 0.9);
  }
  edges(pages);
  const blob = await write(d, pages, ready);
  tick(1);
  return {
    blob,
    lost: pages.reduce((n, p) => n + p.lost, 0),
    letters: pages.reduce((n, p) => n + letterCount(p), 0),
    scans: pages.flatMap((p, i) => (p.scan ? [i + 1] : [])),
  };
}

export function write(d: typeof Docx, pages: Page[], ready: Map<Picture, Ready>): Promise<Blob> {
  const level = headings(pages),
    heads = { 1: d.HeadingLevel.HEADING_1, 2: d.HeadingLevel.HEADING_2, 3: d.HeadingLevel.HEADING_3 };
  const text = (r: Run) =>
    new d.TextRun({
      children: r.text.split('\t').flatMap((t, i) => (i ? [new d.Tab(), t] : [t])),
      bold: r.bold,
      italics: r.italic || undefined,
      color: hex(r.color),
      size: Math.max(2, Math.round(r.size * 2)),
      font: r.font,
      underline: r.underline ? {} : undefined,
      shading: r.shade ? { type: d.ShadingType.CLEAR, fill: hex(r.shade), color: 'auto' } : undefined,
    });
  const runs = (list: Run[]) => {
    const out: (Docx.TextRun | Docx.ExternalHyperlink)[] = [];
    for (let i = 0; i < list.length;) {
      const link = list[i].link;
      let j = i + 1;
      while (link && j < list.length && list[j].link === link) j++;
      out.push(
        link ? new d.ExternalHyperlink({ link, children: list.slice(i, j).map(text) }) : text(list[i]),
      );
      i = j;
    }
    return out;
  };
  const para = (p: Para) => {
    const h = level(p);
    return new d.Paragraph({
      children: runs(p.runs),
      heading: h && heads[h],
      alignment: p.align,
      spacing: {
        before: tw(p.before),
        after: 0,
        line: Math.max(20, tw(p.lead)),
        lineRule: d.LineRuleType.EXACT,
      },
      indent: p.bullet
        ? { left: tw(Math.max(p.left, p.size)), hanging: tw(p.size) }
        : {
            left: tw(p.left),
            right: tw(p.right ?? 0),
            ...(p.first < -0.5 ? { hanging: tw(-p.first) } : p.first > 0.5 ? { firstLine: tw(p.first) } : {}),
          },
      ...(p.bullet ? { numbering: { reference: 'dots', level: 0 } } : {}),
      tabStops: p.tabs.length
        ? steps(p.tabs).map((x) => ({ type: d.TabStopType.LEFT, position: Math.max(1, tw(x)) }))
        : undefined,
    });
  };
  /** An empty line of an exact height. Word also needs one between two tables, or it joins them. */
  const space = (n: number) =>
    new d.Paragraph({
      children: [],
      spacing: { before: 0, after: 0, line: Math.max(20, tw(n)), lineRule: d.LineRuleType.EXACT },
    });
  const image = (x: Picture, float?: { behind: boolean }) => {
    const r = ready.get(x);
    if (!r) return null;
    const [l, t, e, b] = x.box;
    return new d.ImageRun({
      type: r.type,
      data: r.data,
      transformation: { width: ((e - l) * 96) / 72, height: ((b - t) * 96) / 72 },
      ...(float && {
        floating: {
          horizontalPosition: {
            relative: d.HorizontalPositionRelativeFrom.PAGE,
            offset: Math.round(l * 12700),
          },
          verticalPosition: { relative: d.VerticalPositionRelativeFrom.PAGE, offset: Math.round(t * 12700) },
          behindDocument: float.behind,
          wrap: float.behind
            ? { type: d.TextWrappingType.NONE }
            : { type: d.TextWrappingType.SQUARE, side: d.TextWrappingSide.BOTH_SIDES },
          margins: { left: 63500, right: 63500, top: 0, bottom: 0 },
        },
      }),
    });
  };
  const edge = (s: Side | null) =>
    s
      ? { style: d.BorderStyle.SINGLE, size: Math.max(2, Math.round(s.width * 8)), color: hex(s.color) }
      : { style: d.BorderStyle.NONE, size: 0, color: 'auto' };
  const none = edge(null);
  const blocks = (items: Item[]) =>
    items.flatMap((x): (Docx.Paragraph | Docx.Table)[] => {
      switch (x.kind) {
        case 'p':
          return [para(x)];
        case 'picture': {
          const i = image(x.picture);
          return i
            ? [
                new d.Paragraph({
                  children: [i],
                  spacing: { before: tw(x.before), after: 0 },
                  indent: { left: tw(Math.max(0, x.left)) },
                }),
              ]
            : [];
        }
        case 'rule':
          return [
            new d.Paragraph({
              children: [],
              spacing: { before: tw(x.before), after: 0, line: 20, lineRule: d.LineRuleType.EXACT },
              indent: { left: tw(Math.max(0, x.left)), right: tw(Math.max(0, x.right)) },
              border: { top: { ...edge(x.side), space: 0 } },
            }),
          ];
        case 'table':
          return [
            space(x.before),
            new d.Table({
              layout: d.TableLayoutType.FIXED,
              // Without this, Word draws lines where the page has none.
              borders: {
                top: none,
                right: none,
                bottom: none,
                left: none,
                insideHorizontal: none,
                insideVertical: none,
              },
              columnWidths: x.widths.map(tw),
              width: { size: x.widths.reduce((n, w) => n + tw(w), 0), type: d.WidthType.DXA },
              indent: { size: tw(x.left), type: d.WidthType.DXA },
              rows: x.rows.map(
                (r) =>
                  new d.TableRow({
                    cantSplit: true,
                    height: {
                      value: Math.max(
                        20,
                        tw(r.height - Math.max(0, ...r.cells.map((c) => c.sides[0]?.width ?? 0))),
                      ),
                      rule: d.HeightRule.ATLEAST,
                    },
                    children: r.cells.map(
                      (c) =>
                        new d.TableCell({
                          columnSpan: c.cols,
                          rowSpan: c.rows,
                          width: {
                            size: x.widths.slice(c.col, c.col + c.cols).reduce((n, w) => n + tw(w), 0),
                            type: d.WidthType.DXA,
                          },
                          margins: { left: 40, right: 40, top: 0, bottom: 0 },
                          shading: c.fill
                            ? { type: d.ShadingType.CLEAR, fill: hex(c.fill), color: 'auto' }
                            : undefined,
                          borders: {
                            top: edge(c.sides[0]),
                            right: edge(c.sides[1]),
                            bottom: edge(c.sides[2]),
                            left: edge(c.sides[3]),
                          },
                          children: c.blocks.length ? c.blocks.map(para) : [space(1)],
                        }),
                    ),
                  }),
              ),
            }),
          ];
      }
    });
  const framed = pages.some((p) => p.header || p.footer);
  const sections = pages.flatMap((p) => {
    // The margins already hold the space above the first line of each.
    const lines = (list?: Item[]) =>
      list?.length ? blocks([{ ...list[0], before: 0 }, ...list.slice(1)]) : [space(1)];
    const { header, footer } = p;
    const page = {
      size: { width: tw(p.width), height: tw(p.height) },
      margin: {
        left: tw(p.margins[0]),
        top: tw(header ? header[header.length - 1].end : p.margins[1]),
        right: tw(p.margins[2]),
        bottom: tw(footer ? p.height - footer[0].top : p.margins[3]),
        header: header ? tw(header[0].top) : 0,
        footer: footer ? tw(Math.max(0, p.height - footer[footer.length - 1].end)) : 0,
      },
    };
    const bands = p.bands.length ? p.bands : [{ columns: [{ width: 0, gap: 0, items: [] as Item[] }] }];
    return bands.map((b, n) => {
      const children: (Docx.Paragraph | Docx.Table)[] = [];
      const hung = n ? [] : p.floats.flatMap((f) => image(f.picture, f) ?? []);
      // Pictures that float hang from a paragraph that takes up almost no room.
      if (hung.length)
        children.push(
          new d.Paragraph({
            children: hung,
            spacing: { before: 0, after: 0, line: 20, lineRule: d.LineRuleType.EXACT },
          }),
        );
      b.columns.forEach((c, i) => {
        if (i)
          children.push(
            new d.Paragraph({
              children: [new d.ColumnBreak()],
              spacing: { before: 0, after: 0, line: 20, lineRule: d.LineRuleType.EXACT },
            }),
          );
        children.push(...blocks(c.items));
      });
      if (!children.length || children[children.length - 1] instanceof d.Table) children.push(space(1));
      return {
        properties: {
          type: n ? d.SectionType.CONTINUOUS : d.SectionType.NEXT_PAGE,
          page,
          ...(b.columns.length > 1 && {
            column: {
              count: b.columns.length,
              equalWidth: false,
              children: b.columns.map((c) => new d.Column({ width: tw(c.width), space: tw(c.gap) })),
            },
          }),
        },
        // A page without a header has to say so, or Word repeats the one before.
        ...(framed && {
          headers: { default: new d.Header({ children: lines(header) }) },
          footers: { default: new d.Footer({ children: lines(footer) }) },
        }),
        children,
      };
    });
  });
  return d.Packer.toBlob(
    new d.Document({
      // Otherwise Word lays the text out as its 2007 version did.
      compatibility: { version: 15 },
      numbering: {
        config: [
          {
            reference: 'dots',
            levels: [{ level: 0, format: d.LevelFormat.BULLET, text: '•', alignment: d.AlignmentType.LEFT }],
          },
        ],
      },
      sections,
    }),
  );
}
const steps = (v: number[]) => [...new Set(v.map((x) => Math.round(x * 10) / 10))].sort((a, b) => a - b);
