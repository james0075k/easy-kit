import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

export interface Run {
  text: string;
  bold: boolean;
  italic: boolean;
}
export interface Line {
  runs: Run[];
  text: string;
  x: number;
  right: number;
  y: number;
  size: number;
  cells: { x: number; right: number; text: string }[];
}
export interface Block {
  kind: 'h1' | 'h2' | 'h3' | 'li' | 'p';
  runs: Run[];
  text: string;
  ordered?: boolean;
}
const bullet = /^\s*(?:[•●▪◦‣·–*-]|\d{1,3}[.)])\s+/;

/** Groups the loose pieces of text on a page into lines, in reading order. */
export async function pageLines(page: PDFPageProxy): Promise<Line[]> {
  const [content] = await Promise.all([page.getTextContent(), page.getOperatorList()]);
  const fonts = new Map<string, { bold: boolean; italic: boolean }>();
  const style = (id: string) => {
    let s = fonts.get(id);
    if (!s) {
      let name = '';
      try {
        name = (page.commonObjs.get(id) as { name?: string } | null)?.name ?? '';
      } catch {
        /* font not loaded */
      }
      s = { bold: /bold|black|heavy|semib/i.test(name), italic: /ital|obliq/i.test(name) };
      fonts.set(id, s);
    }
    return s;
  };
  const lines: Line[] = [];
  let cur: Line | null = null;
  for (const it of content.items) {
    if (!('str' in it) || !it.str.trim()) continue;
    const [, , c, d, x, y] = it.transform as number[];
    const size = Math.hypot(c, d) || it.height || 10,
      right = x + it.width,
      st = style(it.fontName);
    if (!cur || Math.abs(cur.y - y) > Math.max(size, cur.size) * 0.45 || x < cur.right - size) {
      cur = { runs: [], text: '', x, right: x, y, size, cells: [] };
      lines.push(cur);
    }
    const gap = x - cur.right,
      first = !cur.runs.length;
    const wide = !first && gap > size * 1.2;
    const sep = first
      ? ''
      : wide
        ? '\t'
        : gap > size * 0.12 && !/\s$/.test(cur.text) && !/^\s/.test(it.str)
          ? ' '
          : '';
    if (first || wide) cur.cells.push({ x, right, text: it.str.trim() });
    else {
      const cell = cur.cells[cur.cells.length - 1];
      cell.text += sep + it.str;
      cell.right = right;
    }
    const last = cur.runs[cur.runs.length - 1];
    if (last && last.bold === st.bold && last.italic === st.italic) last.text += sep + it.str;
    else {
      if (last) last.text += sep;
      cur.runs.push({ text: it.str, ...st });
    }
    cur.text += sep + it.str;
    cur.right = Math.max(cur.right, right);
    cur.size = Math.max(cur.size, size);
  }
  return lines;
}
const all = async (doc: PDFDocumentProxy, tick?: (f: number) => void) => {
  const pages: Line[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    pages.push(await pageLines(await doc.getPage(i)));
    tick?.(i / doc.numPages);
  }
  return pages;
};
/** Turns lines into headings, list items and paragraphs, page by page. */
export async function documentBlocks(doc: PDFDocumentProxy, tick?: (f: number) => void): Promise<Block[][]> {
  const pages = await all(doc, tick);
  const weight = new Map<number, number>();
  for (const l of pages.flat()) {
    const k = Math.round(l.size * 2) / 2;
    weight.set(k, (weight.get(k) ?? 0) + l.text.length);
  }
  const body = [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11;
  const level = (l: Line): Block['kind'] => {
    if (bullet.test(l.text)) return 'li';
    const r = l.size / body;
    if (l.text.length < 140) {
      if (r > 1.6) return 'h1';
      if (r > 1.28) return 'h2';
      if (r > 1.1 || (l.runs.every((x) => x.bold) && l.text.length < 90 && !/[.,;:]$/.test(l.text)))
        return 'h3';
    }
    return 'p';
  };
  return pages.map((lines) => {
    const right = Math.max(0, ...lines.map((l) => l.right));
    const out: Block[] = [];
    let prev: Line | null = null;
    for (const l of lines) {
      const kind = level(l),
        block = out[out.length - 1];
      const gap = prev ? prev.y - l.y : 0;
      const flows =
        prev &&
        block &&
        gap > 0 &&
        gap < l.size * 1.75 &&
        Math.abs(prev.size - l.size) < l.size * 0.1 &&
        kind !== 'li' &&
        !l.text.includes('\t') &&
        !prev.text.includes('\t');
      const joins =
        flows &&
        (kind === block.kind
          ? kind !== 'p' || prev!.right > right * 0.78
          : block.kind === 'li' && kind === 'p' && l.x > prev!.x - 1);
      if (joins) {
        const split = /\p{L}-$/u.test(block.text) && /^\p{Ll}/u.test(l.text),
          last = block.runs[block.runs.length - 1];
        if (split) last.text = last.text.replace(/-$/, '');
        else last.text += ' ';
        block.runs.push(...l.runs);
        block.text = split ? block.text.slice(0, -1) + l.text : `${block.text} ${l.text}`;
      } else {
        const runs = l.runs.map((r) => ({ ...r }));
        const ordered = kind === 'li' && /^\s*\d/.test(l.text);
        if (kind === 'li') {
          let cut = l.text.match(bullet)![0].length;
          for (const r of runs) {
            const n = Math.min(cut, r.text.length);
            r.text = r.text.slice(n);
            cut -= n;
            if (!cut) break;
          }
        }
        out.push({ kind, runs, text: kind === 'li' ? l.text.replace(bullet, '') : l.text, ordered });
      }
      prev = l;
    }
    return out;
  });
}
export async function plainText(doc: PDFDocumentProxy): Promise<string> {
  return (await documentBlocks(doc))
    .map((p) => p.map((b) => b.text.replace(/\t/g, '  ')).join('\n'))
    .join('\n\n')
    .trim();
}
const mdEsc = (s: string) => s.replace(/([\\`*_[\]<>])/g, '\\$1');
export function toMarkdown(pages: Block[][]): string {
  const inline = (runs: Run[], plain: boolean) =>
    runs
      .map((r) => {
        const t = mdEsc(r.text.replace(/\t/g, '  '));
        if (plain || !t.trim() || !(r.bold || r.italic)) return t;
        const m = r.bold && r.italic ? '***' : r.bold ? '**' : '*';
        return t.replace(/^(\s*)([\s\S]*?)(\s*)$/, `$1${m}$2${m}$3`);
      })
      .join('');
  let out = '',
    before: Block['kind'] | '' = '';
  for (const b of pages.flat()) {
    const text = inline(b.runs, b.kind.startsWith('h')).trim();
    if (!text) continue;
    out +=
      (out ? (b.kind === 'li' && before === 'li' ? '\n' : '\n\n') : '') +
      { h1: '# ', h2: '## ', h3: '### ', li: b.ordered ? '1. ' : '- ', p: '' }[b.kind] +
      text;
    before = b.kind;
  }
  return out + '\n';
}
/** Works out table columns from the empty vertical gaps that every multi-cell row shares. */
export async function documentTables(
  doc: PDFDocumentProxy,
  tick?: (f: number) => void,
): Promise<string[][][]> {
  return (await all(doc, tick)).map((lines) => {
    const cells = lines
      .flatMap((l) => l.cells.map((c) => ({ ...c, y: l.y, size: l.size })))
      .sort((a, b) => b.y - a.y || a.x - b.x);
    const rows: (typeof cells)[] = [];
    for (const c of cells) {
      const r = rows[rows.length - 1];
      if (r && Math.abs(r[0].y - c.y) < c.size * 0.5) r.push(c);
      else rows.push([c]);
    }
    const spans = rows
      .filter((r) => r.length > 1)
      .flat()
      .map((c) => [c.x, c.right] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    const cols: [number, number][] = [];
    for (const s of spans) {
      const l = cols[cols.length - 1];
      if (l && s[0] <= l[1] + 1) l[1] = Math.max(l[1], s[1]);
      else cols.push([...s]);
    }
    if (!cols.length) return rows.map((r) => [r[0].text]);
    return rows.map((r) => {
      if (r.length === 1 && r[0].x <= cols[0][1]) return [r[0].text];
      const out = Array<string>(cols.length).fill('');
      for (const c of r) {
        const mid = (c.x + c.right) / 2;
        let k = cols.findIndex((s) => mid <= s[1] + 1);
        if (k < 0) k = cols.length - 1;
        out[k] = out[k] ? `${out[k]} ${c.text}` : c.text;
      }
      return out;
    });
  });
}
