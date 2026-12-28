import { PDFDocument, rgb, StandardFonts, type PDFPage } from '@cantoo/pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { inOrder, type Letter } from '../src/engines/files/pdf-draw.ts';
import {
  edges,
  family,
  readLayout,
  type Grid,
  type Item,
  type Page,
  type Para,
} from '../src/engines/files/pdf-layout.ts';

type Draw = (text: string, x: number, y: number, size?: number, bold?: boolean) => void;
async function layout(draw: (t: Draw, p: PDFPage) => void): Promise<Page> {
  const d = await PDFDocument.create(),
    f = await d.embedFont(StandardFonts.Helvetica),
    b = await d.embedFont(StandardFonts.HelveticaBold),
    p = d.addPage([600, 800]);
  // Measured from the top, which is easier to read here.
  draw((s, x, y, size = 11, bold) => p.drawText(s, { x, y: 800 - y, size, font: bold ? b : f }), p);
  const doc = await pdfjs.getDocument({ data: await d.save(), fontExtraProperties: true, verbosity: 0 })
    .promise;
  const page = await readLayout((await doc.getPage(1)) as never, pdfjs.OPS);
  return page;
}
const items = (p: Page): Item[] => p.bands.flatMap((b) => b.columns.flatMap((c) => c.items));
const text = (p: Para) => p.runs.map((r) => r.text).join('');
const line = 'Members agreed that the reading room';

describe('PDF layout', () => {
  it('joins lines into a paragraph and keeps bold', async () => {
    const p = await layout((t) => {
      t('Report', 50, 60, 22, true);
      t('The committee met on Tuesday to review the plan for the new library and to', 50, 100);
      t('agree a date.', 50, 115);
      t('A second paragraph.', 50, 145);
    });
    const list = items(p) as Para[];
    expect(list.map(text)).toEqual([
      'Report',
      'The committee met on Tuesday to review the plan for the new library and to agree a date.',
      'A second paragraph.',
    ]);
    expect(list[0].runs[0]).toMatchObject({ bold: true, size: 22, font: 'Arial' });
    expect(list[1].runs[0].bold).toBe(false);
  });
  it('reads a ruled table with a merged cell and a coloured heading', async () => {
    const p = await layout((t, page) => {
      const L = (x1: number, y1: number, x2: number, y2: number) =>
        page.drawLine({ start: { x: x1, y: 800 - y1 }, end: { x: x2, y: 800 - y2 }, thickness: 1 });
      page.drawRectangle({ x: 50, y: 680, width: 300, height: 20, color: rgb(0, 0, 0.5) });
      for (const y of [100, 120, 140, 160]) L(50, y, 350, y);
      L(50, 100, 50, 160);
      L(350, 100, 350, 160);
      L(200, 100, 200, 140);
      t('Region', 55, 114);
      t('Total', 205, 114);
      t('Pokhara', 55, 134);
      t('3180', 205, 134);
      t('All regions', 55, 154);
    });
    const g = items(p).find((i) => i.kind === 'table') as Grid;
    expect(g.rows.map((r) => r.cells.map((c) => [c.cols, c.blocks.map(text).join()]))).toEqual([
      [
        [1, 'Region'],
        [1, 'Total'],
      ],
      [
        [1, 'Pokhara'],
        [1, '3180'],
      ],
      [[2, 'All regions']],
    ]);
    expect(g.rows[0].cells[0].fill).toBe('#000080');
    expect(g.widths.map(Math.round)).toEqual([150, 150]);
  });
  it('finds columns of text, two or three, and reads down each one', async () => {
    for (const n of [2, 3]) {
      const size = n === 2 ? 11 : 8,
        step = n === 2 ? 260 : 170;
      const p = await layout((t) => {
        t('News', 50, 60, 20, true);
        for (let c = 0; c < n; c++)
          for (let i = 0; i < 9; i++) t(`${line} ${c}${i}`, 50 + c * step, 100 + i * 14, size);
      });
      const band = p.bands.find((b) => b.columns.length > 1)!;
      expect(band.columns).toHaveLength(n);
      band.columns.forEach((c, i) => {
        const s = (c.items as Para[]).map(text).join(' ');
        expect(s).toContain(`${i}0`);
        expect(s).toContain(`${i}8`);
        expect(s).not.toContain(`${(i + 1) % n}0`);
      });
    }
  });
  it('treats rows of short words as a table, not as columns', async () => {
    const p = await layout((t) => {
      ['Rent|45,000', 'Light|6,200', 'Wages|210,000', 'Water|900', 'Phone|1,100'].forEach((r, i) => {
        t(r.split('|')[0], 50, 100 + i * 20);
        t(r.split('|')[1], 300, 100 + i * 20);
      });
    });
    const g = items(p).find((i) => i.kind === 'table') as Grid;
    expect(g.rows).toHaveLength(5);
    expect(g.rows[2].cells.map((c) => c.blocks.map(text).join())).toEqual(['Wages', '210,000']);
    expect(g.rows.every((r) => r.cells.every((c) => c.sides.every((s) => !s)))).toBe(true);
  });
  it('loses no words from a page that mixes everything', async () => {
    const words: string[] = [];
    const p = await layout((t, page) => {
      const w = (s: string, x: number, y: number) => {
        words.push(...s.split(' '));
        t(s, x, y);
      };
      page.drawRectangle({
        x: 45,
        y: 560,
        width: 200,
        height: 60,
        borderWidth: 1,
        borderColor: rgb(0, 0, 0),
      });
      w('alpha beta gamma', 50, 60);
      w('delta', 480, 60);
      w('inside box', 60, 210);
      w('beside box', 300, 210);
      w('last words', 250, 700);
    });
    const all = items(p)
      .flatMap((i) =>
        i.kind === 'p'
          ? [i]
          : i.kind === 'table'
            ? i.rows.flatMap((r) => r.cells.flatMap((c) => c.blocks))
            : [],
      )
      .map(text)
      .join(' ');
    for (const w of words) expect(all).toContain(w);
  });
  it('does not take strips of shading inside a cell for more cells', async () => {
    const p = await layout((t, page) => {
      for (const y of [100, 130, 160])
        page.drawLine({ start: { x: 50, y: 800 - y }, end: { x: 350, y: 800 - y }, thickness: 1 });
      for (const x of [50, 200, 350])
        page.drawLine({ start: { x, y: 700 }, end: { x, y: 640 }, thickness: 1 });
      page.drawRectangle({ x: 56, y: 670, width: 138, height: 14, color: rgb(0.9, 0.9, 0.9) });
      page.drawRectangle({ x: 56, y: 684, width: 138, height: 14, color: rgb(0.9, 0.9, 0.9) });
      ['One', 'Two', 'Three', 'Four'].forEach((w, i) => t(w, 60 + (i % 2) * 150, 118 + (i >> 1) * 30));
    });
    const g = items(p).find((i) => i.kind === 'table') as Grid;
    expect(g.rows.map((r) => r.cells.length)).toEqual([2, 2]);
  });
  it('makes headers and footers of lines that come back on other pages', async () => {
    const make = (n: number) =>
      layout((t) => {
        t('User guide', 250, 40);
        t(`Only on page ${'abc'[n]}`, 50, 300);
        t(`${n + 1} | Page`, 50, 770);
      });
    const pages = [await make(0), await make(1), await make(2)];
    edges(pages);
    pages.forEach((p, n) => {
      expect((p.header as Para[]).map(text)).toEqual(['User guide']);
      expect((p.footer as Para[]).map(text)).toEqual([`${n + 1} | Page`]);
      expect((items(p) as Para[]).map(text)).toEqual([`Only on page ${'abc'[n]}`]);
    });
    const chapters = [1, 2, 3].map((n) => layout((t) => t(`Chapter ${n}`, 50, 60, 24)));
    const book = await Promise.all(chapters);
    edges(book);
    expect(book.every((p) => !p.header)).toBe(true);
    const one = [await make(0)];
    edges(one);
    expect(one[0].header).toBeUndefined();
    expect(items(one[0])).toHaveLength(3);
  });
  it('names fonts that Word knows', () => {
    expect(family({ name: 'BAAAAA+TimesNewRomanPS-BoldMT' })).toBe('Times New Roman');
    expect(family({ name: 'Helvetica-Oblique' })).toBe('Arial');
    expect(family({ name: 'ABCDEF+OpenSans-Regular' })).toBe('Open Sans');
    expect(family({ name: 'F1', isSerifFont: true })).toBe('Times New Roman');
  });
});
describe('Nepali letters', () => {
  const make = (list: string[]) =>
    list.map((text, i): Letter => ({
      text,
      box: [i, 0, i + 1, 1],
      from: [i, 1],
      to: [i + 1, 1],
      size: 1,
      font: '',
      color: '',
      hidden: false,
    }));
  const read = (...l: string[]) =>
    inOrder(make(l))
      .map((x) => x.text)
      .join('');
  it('puts the short i after its consonant, as it is written', () => {
    expect(read('ि', 'क', 'स', 'ा', 'न')).toBe('किसान');
    expect(read('र', 'ो', 'ि', 'क', 'य', 'ो')).toBe('रोकियो');
    expect(read('ि', 'स', '्', 'थ', 'त')).toBe('स्थित');
    expect(read('नि', 'य', 'म')).toBe('नियम');
  });
  it('covers both letters with one box', () => {
    expect(inOrder(make(['ि', 'क']))[0].box).toEqual([0, 0, 2, 1]);
  });
});
