import type { PDFPageProxy } from 'pdfjs-dist';
import { around, at, follow, inOrder, type Box, type FontInfo, type Letter, type Path } from './pdf-draw.ts';

/** What a page is made of, in points. `word-layout.ts` turns it into a Word file. */
export interface Run {
  text: string;
  font: string;
  size: number;
  bold: boolean;
  italic: boolean;
  color: string;
  underline?: boolean;
  shade?: string;
  link?: string;
}
export interface Para {
  kind: 'p';
  runs: Run[];
  align: 'left' | 'right' | 'center' | 'both';
  /** Empty space above. */
  before: number;
  /** From one line to the next. */
  lead: number;
  left: number;
  first: number;
  bullet: boolean;
  tabs: number[];
  size: number;
  /** Space kept free on the right. */
  right?: number;
  /** Where it starts and ends on the page. */
  top: number;
  end: number;
}
export interface Side {
  color: string;
  width: number;
}
export interface Cell {
  col: number;
  cols: number;
  rows: number;
  fill?: string;
  /** top, right, bottom, left */
  sides: (Side | null)[];
  blocks: Para[];
}
export interface Grid {
  kind: 'table';
  before: number;
  left: number;
  widths: number[];
  rows: { height: number; cells: Cell[] }[];
}
export interface Picture {
  box: Box;
  /** The picture itself, or nothing when that part of the page has to be photographed. */
  source?: unknown;
  m?: number[];
}
export interface Placed {
  kind: 'picture';
  before: number;
  left: number;
  picture: Picture;
}
export interface Rule {
  kind: 'rule';
  before: number;
  left: number;
  right: number;
  side: Side;
  top: number;
  end: number;
}
export type Item = Para | Grid | Placed | Rule;
export interface Band {
  columns: { width: number; gap: number; items: Item[] }[];
}
export interface Page {
  width: number;
  height: number;
  /** left, top, right, bottom */
  margins: [number, number, number, number];
  bands: Band[];
  /** Lines that come back on other pages, once `edges` has found them. */
  header?: (Para | Rule)[];
  footer?: (Para | Rule)[];
  floats: { picture: Picture; behind: boolean }[];
  /** Text was only there to be searched, behind a scan. */
  scan: boolean;
  /** Letters the file gives no text for. */
  lost: number;
}

interface Seg {
  x: number;
  r: number;
  y: number;
  size: number;
  runs: Run[];
  text: string;
  /** A bullet that was drawn, not typed. */
  dot?: boolean;
  /** Where the line would have to stop, when a picture stands beside it. */
  stop?: number;
}
interface Row {
  y: number;
  size: number;
  segs: Seg[];
}
interface Line extends Side {
  /** Position across, then from and to along the line. */
  at: number;
  a: number;
  b: number;
  /** The edge of a coloured area, which has no line of its own. */
  soft: boolean;
}
interface Table {
  box: Box;
  xs: number[];
  ys: number[];
  cells: {
    r: number;
    c: number;
    rs: number;
    cs: number;
    box: Box;
    fill?: string;
    sides: (Side | null)[];
    segs: Seg[];
  }[];
}

const mark = /^\s*[•●▪◦‣■□○∙·]\s*/u;
const numbered = /^\s*(?:\(?\d{1,3}[.)]|\(?[a-zA-Z][.)])\s+/;
const white = (c: string | null) => !c || /^#(?:f[c-f]){3}$/i.test(c);
const overlap = (a: Box, b: Box, e = 0) =>
  a[0] <= b[2] + e && a[2] >= b[0] - e && a[1] <= b[3] + e && a[3] >= b[1] - e;
const holds = (b: Box, x: number, y: number) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
const wide = (b: Box) => b[2] - b[0];
const high = (b: Box) => b[3] - b[1];
const join = (a: Box, b: Box): Box => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[2], b[2]),
  Math.max(a[3], b[3]),
];

/** "BAAAAA+TimesNewRomanPS-BoldMT" becomes "Times New Roman". */
export function family(f: FontInfo | null): string {
  let n = (f?.name ?? '').replace(/^[A-Z]{6}\+/, '').replace(/[,-].*$/, '');
  n = n.replace(/(?:PS)?(?:MT)?$/, '').replace(/(?:Bold|Italic|Oblique|Regular)+$/, '');
  if (/^(helvetica|arial|liberation ?sans|nimbus ?sans)/i.test(n)) return 'Arial';
  if (/^(times|liberation ?serif|nimbus ?rom)/i.test(n)) return 'Times New Roman';
  if (/^(courier|liberation ?mono|nimbus ?mono)/i.test(n)) return 'Courier New';
  if (n.length < 4 || /\d{2}|_/.test(n))
    return f?.isMonospace ? 'Courier New' : f?.isSerifFont ? 'Times New Roman' : 'Arial';
  return n.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
}

/** Groups boxes that touch, and returns the members of each group. */
function groups<T extends { box: Box }>(list: T[], gap: number): { box: Box; of: T[] }[] {
  const out: { box: Box; of: T[] }[] = [];
  for (const x of list) {
    let g = { box: x.box, of: [x] };
    for (let i = out.length - 1; i >= 0; i--)
      if (overlap(out[i].box, g.box, gap)) {
        g = { box: join(out[i].box, g.box), of: [...out[i].of, ...g.of] };
        out.splice(i, 1);
        i = out.length;
      }
    out.push(g);
  }
  return out;
}
const steps = (v: number[], e: number) => {
  const out: number[] = [];
  for (const x of [...v].sort((a, b) => a - b)) if (!out.length || x - out[out.length - 1] > e) out.push(x);
  return out;
};

/** Sorts drawn shapes into lines, coloured areas, bullets and drawings. */
function shapes(paths: Path[], page: Box) {
  const across: Line[] = [],
    down: Line[] = [],
    areas: { box: Box; color: string }[] = [],
    dots: Box[] = [],
    art: { box: Box; plain: boolean; line?: boolean }[] = [];
  for (const p of paths) {
    const box = around(p.points),
      w = wide(box),
      h = high(box);
    if (!overlap(box, page) || (white(p.fill) && !p.stroke)) continue;
    const straight =
      !p.curved &&
      p.points.every((q, i) => {
        const o = p.points[i - 1];
        return !o || Math.abs(o[0] - q[0]) < 0.6 || Math.abs(o[1] - q[1]) < 0.6;
      });
    if (p.fill && w < 8 && h < 8 && w > 1 && Math.abs(w - h) < 1.5) {
      dots.push(box);
      continue;
    }
    // A line, or a coloured bar so thin that it is one.
    if (p.fill && !p.stroke && straight && Math.min(w, h) <= 2.5) {
      const side = { color: p.fill, width: Math.max(0.25, Math.min(w, h)), soft: false };
      if (w > h) across.push({ ...side, at: (box[1] + box[3]) / 2, a: box[0], b: box[2] });
      else down.push({ ...side, at: (box[0] + box[2]) / 2, a: box[1], b: box[3] });
      continue;
    }
    if (!straight) {
      art.push({ box, plain: false, line: p.points.length === 2 });
      continue;
    }
    if (p.stroke && !white(p.stroke))
      p.points.forEach((q, i) => {
        const o = p.points[i - 1];
        if (!o) return;
        const side = { color: p.stroke!, width: Math.max(0.25, p.width), soft: false };
        if (Math.abs(o[1] - q[1]) < 0.6 && Math.abs(o[0] - q[0]) > 1)
          across.push({ ...side, at: q[1], a: Math.min(o[0], q[0]), b: Math.max(o[0], q[0]) });
        else if (Math.abs(o[0] - q[0]) < 0.6 && Math.abs(o[1] - q[1]) > 1)
          down.push({ ...side, at: q[0], a: Math.min(o[1], q[1]), b: Math.max(o[1], q[1]) });
      });
    if (p.fill && !white(p.fill)) {
      areas.push({ box, color: p.fill });
      art.push({ box, plain: true });
    }
  }
  return { across, down, areas, dots, art };
}

/** Lines that cross, and coloured areas, make tables. A single box counts as a table with one cell. */
function tables(across: Line[], down: Line[], areas: { box: Box; color: string }[], page: Box): Table[] {
  // Programs often shade a cell with several smaller strips, so inside drawn lines colour adds no edges.
  const hard = areas.length ? tables(across, down, [], page).filter((t) => t.cells.length > 1) : [];
  const soft = areas
    .filter((a) => !hard.some((t) => holds(t.box, (a.box[0] + a.box[2]) / 2, (a.box[1] + a.box[3]) / 2)))
    .filter((a) => high(a.box) < high(page) * 0.7 && wide(a.box) > 12 && high(a.box) > 8)
    .map((a) => {
      const [l, t, r, b] = a.box,
        s = { color: a.color, width: 0, soft: true };
      return {
        across: [t, b].map((y) => ({ ...s, at: y, a: l, b: r })),
        down: [l, r].map((x) => ({ ...s, at: x, a: t, b })),
      };
    });
  const H = [...across, ...soft.flatMap((s) => s.across)],
    V = [...down, ...soft.flatMap((s) => s.down)];
  const parts = [
    ...H.map((line) => ({ box: [line.a, line.at, line.b, line.at] as Box, line, flat: true })),
    ...V.map((line) => ({ box: [line.at, line.a, line.at, line.b] as Box, line, flat: false })),
  ];
  const out: Table[] = [];
  for (const g of groups(parts, 2.5)) {
    const hs = g.of.filter((p) => p.flat).map((p) => p.line),
      vs = g.of.filter((p) => !p.flat).map((p) => p.line),
      xs = steps(
        vs.map((v) => v.at),
        3.5,
      ),
      ys = steps(
        hs.map((h) => h.at),
        3.5,
      );
    if (xs.length < 2 || ys.length < 2 || xs.length > 40 || ys.length > 200) continue;
    const find = (list: Line[], where: number, mid: number) => {
      const l = list.filter((v) => Math.abs(v.at - where) < 3.6 && v.a <= mid && v.b >= mid);
      return l.find((v) => !v.soft) ?? l[0];
    };
    const side = (l?: Line): Side | null =>
      l && !l.soft ? { color: l.color, width: Math.min(6, l.width) } : null;
    const nr = ys.length - 1,
      nc = xs.length - 1,
      used = new Set<number>(),
      cells: Table['cells'] = [];
    for (let r = 0; r < nr; r++)
      for (let c = 0; c < nc; c++) {
        if (used.has(r * nc + c)) continue;
        let cs = 1,
          rs = 1;
        while (c + cs < nc && !used.has(r * nc + c + cs) && !find(V, xs[c + cs], (ys[r] + ys[r + 1]) / 2))
          cs++;
        const free = (row: number) => {
          for (let k = c; k < c + cs; k++)
            if (used.has(row * nc + k) || find(H, ys[row], (xs[k] + xs[k + 1]) / 2)) return false;
          return true;
        };
        while (r + rs < nr && free(r + rs)) rs++;
        for (let i = r; i < r + rs; i++) for (let k = c; k < c + cs; k++) used.add(i * nc + k);
        const box: Box = [xs[c], ys[r], xs[c + cs], ys[r + rs]],
          mx = (box[0] + box[2]) / 2,
          my = (box[1] + box[3]) / 2;
        cells.push({
          r,
          c,
          rs,
          cs,
          box,
          // The last one painted is the one that shows.
          fill: areas.findLast((a) => holds(a.box, mx, my))?.color,
          sides: [
            side(find(H, box[1], mx)),
            side(find(V, box[2], my)),
            side(find(H, box[3], mx)),
            side(find(V, box[0], my)),
          ],
          segs: [],
        });
      }
    out.push({ box: [xs[0], ys[0], xs[nc], ys[nr]], xs, ys, cells });
  }
  // A box inside a cell of another table can't be written as a table of its own.
  return out.filter(
    (t) =>
      !out.some(
        (o) =>
          o !== t &&
          holds(o.box, t.box[0], t.box[1]) &&
          holds(o.box, t.box[2], t.box[3]) &&
          wide(o.box) * high(o.box) > wide(t.box) * high(t.box),
      ),
  );
}

/** Letters into pieces of text that belong together, cut where a line of a table runs through. */
function pieces(letters: Letter[], style: (l: Letter) => Omit<Run, 'text'>, cuts: Line[]): Seg[] {
  const out: Seg[] = [];
  let cur: Seg | null = null,
    last: Letter | null = null;
  const same = (a: Omit<Run, 'text'>, b: Omit<Run, 'text'>) =>
    a.font === b.font &&
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.color === b.color &&
    a.underline === b.underline &&
    a.shade === b.shade &&
    a.link === b.link &&
    Math.abs(a.size - b.size) < 0.3;
  for (const l of letters) {
    const blank = !l.text.trim(),
      x = l.from[0],
      y = l.from[1];
    if (last && l.text === last.text && Math.hypot(x - last.from[0], y - last.from[1]) < l.size * 0.12)
      continue;
    const gap = cur ? x - cur.r : 0;
    if (
      !cur ||
      !last ||
      Math.abs(y - cur.y) > Math.max(l.size, cur.size) * 0.45 ||
      gap > l.size * 1.5 ||
      gap < -l.size * 0.6 ||
      (!blank && cuts.some((c) => c.at > cur!.r - 1 && c.at < x + 1 && c.a < y && c.b > y - l.size * 0.5))
    ) {
      if (blank) {
        cur = null;
        continue;
      }
      cur = { x, r: x, y, size: l.size, runs: [], text: '' };
      out.push(cur);
    } else if (!blank && gap > l.size * 0.17 && !/\s$/.test(cur.runs[cur.runs.length - 1].text))
      cur.runs[cur.runs.length - 1].text += ' ';
    const st = style(l),
      run = cur.runs[cur.runs.length - 1];
    if (run && (blank || same(run, st))) run.text += l.text;
    else cur.runs.push({ text: l.text, ...st });
    if (!blank) {
      cur.r = Math.max(cur.r, l.to[0]);
      cur.size = Math.max(cur.size, l.size);
    }
    last = l;
  }
  for (const s of out) {
    const r = s.runs[s.runs.length - 1];
    r.text = r.text.trimEnd();
    // The space after a link or an underlined word is not part of it.
    s.runs.forEach((x, i) => {
      const next = s.runs[i + 1];
      if (next && (x.link || x.underline || x.shade) && x.text.endsWith(' ')) {
        x.text = x.text.trimEnd();
        next.text = ` ${next.text}`;
      }
    });
    s.text = s.runs.map((x) => x.text).join('');
  }
  return out;
}
/** Pieces of text on the same line, from left to right. */
function rowsOf(segs: Seg[]): Row[] {
  const rows: Row[] = [];
  for (const s of [...segs].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.findLast((r) => Math.abs(r.y - s.y) < Math.min(r.size, s.size) * 0.4);
    if (row) {
      row.segs.push(s);
      row.size = Math.max(row.size, s.size);
    } else rows.push({ y: s.y, size: s.size, segs: [s] });
  }
  for (const row of rows) {
    const out: Seg[] = [];
    for (const s of row.segs.sort((a, b) => a.x - b.x)) {
      const p = out[out.length - 1];
      // Words in bold are often drawn after the rest of their line.
      if (p && s.x - p.r < s.size * 0.75) {
        const runs = [...p.runs];
        if (s.x - p.r > s.size * 0.12) runs.push({ ...runs[runs.length - 1], text: ' ' });
        out[out.length - 1] = {
          ...p,
          r: Math.max(p.r, s.r),
          size: Math.max(p.size, s.size),
          runs: [...runs, ...s.runs],
          text: `${p.text} ${s.text}`,
        };
      } else out.push(s);
    }
    row.segs = out;
  }
  return rows;
}

const room = (r: Run[]) => r.reduce((n, x) => n + x.text.length, 0);
/** Lines of text into paragraphs. `top` is where the space above the first one is measured from. */
function paragraphs(
  rows: Row[],
  L: number,
  R: number,
  top: number,
  from = L,
  to = R,
): { list: Para[]; bottom: number } {
  interface Text extends Seg {
    tabs: number[];
    li: boolean;
  }
  const open: { lines: Text[]; lead: number }[] = [];
  for (const [n, row] of rows.entries()) {
    const a = row.segs[0],
      z = row.segs[row.segs.length - 1],
      next = rows[n + 1];
    const s: Text = {
      ...a,
      r: z.r,
      size: row.size,
      runs: row.segs.flatMap((x, i) =>
        i ? [{ ...x.runs[0], underline: undefined, shade: undefined, text: '\t' }, ...x.runs] : x.runs,
      ),
      text: row.segs.map((x) => x.text).join('\t'),
      tabs: row.segs.slice(1).map((x) => x.x - L),
      li: !!a.dot || mark.test(a.text) || numbered.test(row.segs.map((x) => x.text).join(' ')),
    };
    const p = open[open.length - 1],
      last = p?.lines[p.lines.length - 1];
    let joined = false;
    if (last && !s.li && !s.tabs.length && Math.abs(last.size - s.size) < 0.7) {
      const gap = s.y - last.y,
        end = Math.min(to, last.stop ?? to),
        word = s.text.split(/\s/)[0].length * ((s.r - s.x) / Math.max(1, s.text.length)),
        first = p.lines[0],
        // The next word would have fitted on the line above, so its author pressed Enter there.
        ended = last.r + word + s.size * 0.3 < end - s.size * 0.4,
        // Lines that end or stand together on the right or in the middle were broken by hand too.
        apart = Math.abs(s.x - last.x) > s.size * 0.7,
        byHand = Math.abs(s.x - last.x) > 2 && Math.min(s.x, last.x) > from + (to - from) * 0.15,
        // Indented just like the line above, while the next one goes back: a new paragraph begins here.
        indented =
          p.lines.length === 1 &&
          !first.li &&
          !apart &&
          s.x > from + s.size &&
          !!next &&
          next.y - row.y < s.size * 1.9 &&
          s.x - next.segs[0].x > s.size * 0.7;
      const start =
        first.li && p.lines.length === 1
          ? s.x > first.x + 2
          : p.lines.length === 1
            ? !apart || (s.x < last.x && last.x - s.x < s.size * 4)
            : !apart;
      joined =
        gap > 0 &&
        gap < s.size * 1.9 &&
        (p.lines.length < 2 || Math.abs(gap - p.lead) < s.size * 0.2) &&
        !ended &&
        !byHand &&
        !indented &&
        start;
      if (joined && p.lines.length < 2) p.lead = gap;
    }
    if (joined) p.lines.push(s);
    else open.push({ lines: [s], lead: s.size * 1.2 });
  }
  let cursor = top;
  const list = open.map(({ lines, lead }): Para => {
    const a = lines[0],
      body = lines.length > 1 ? lines.slice(1) : lines,
      x0 = Math.min(...body.map((l) => l.x)),
      right = lines.every((l) => Math.abs(l.r - to) < 3 && l.x > from + (to - from) * 0.15),
      center = lines.every((l) => Math.abs(l.x - from - (to - l.r)) < 5 && l.x > from + 8),
      both =
        lines.length > 2 && lines.slice(0, -1).every((l) => Math.abs(l.r - Math.min(to, l.stop ?? to)) < 2.5);
    // Word sets a line's letters about four fifths of the way down the line.
    const start = a.y - lead * 0.8,
      before = Math.max(0, start - cursor);
    const begins = Math.max(cursor, start);
    cursor = begins + lead * lines.length;
    let runs = lines.flatMap((l, i) => {
      const r = l.runs.map((q) => ({ ...q }));
      const z = r[r.length - 1];
      if (i < lines.length - 1) {
        // "infor-" at the end of a line and "mation" on the next are one word.
        const next = lines[i + 1].text;
        if (/\p{Ll}-$/u.test(z.text) && /^\p{Ll}/u.test(next)) z.text = z.text.slice(0, -1);
        else if (!/\s$/.test(z.text)) z.text += ' ';
      }
      return r;
    });
    const typed = mark.exec(runs.map((r) => r.text).join('')),
      bullet = !!a.dot || !!typed;
    let left = x0 - L;
    if (typed) {
      let n = typed[0].length;
      runs = runs
        .map((r) => {
          const k = Math.min(n, r.text.length);
          n -= k;
          return { ...r, text: r.text.slice(k) };
        })
        .filter((r) => r.text);
      if (lines.length < 2) left = a.x - L + a.size * 1.2;
    }
    const align = right ? 'right' : center && !bullet ? 'center' : both ? 'both' : 'left';
    const flush = align === 'right' || align === 'center';
    return {
      kind: 'p',
      runs: runs.length ? runs : a.runs,
      align,
      before,
      lead,
      left: flush ? from - L : Math.max(0, left),
      right: Math.max(0, R - to),
      first: flush || bullet ? 0 : a.x - L - Math.max(0, left),
      bullet,
      tabs: a.tabs,
      size: a.size,
      top: begins,
      end: cursor,
    };
  });
  return { list, bottom: cursor };
}

/** Looks for text in rows that lines up in columns, without any lines drawn. */
function bare(rows: Row[], from: number): { to: number; columns: [number, number][] } | null {
  if (rows[from].segs.length < 2) return null;
  let columns: [number, number][] = [],
    many = 0,
    to = from;
  for (let i = from; i < rows.length; i++) {
    const row = rows[i];
    if (i > from && row.y - rows[i - 1].y > row.size * 3.2) break;
    const all = [...columns, ...row.segs.map((s): [number, number] => [s.x, s.r])].sort(
      (a, b) => a[0] - b[0],
    );
    const merged: [number, number][] = [];
    for (const c of all) {
      const p = merged[merged.length - 1];
      if (p && c[0] < p[1] + 5) p[1] = Math.max(p[1], c[1]);
      else merged.push([...c]);
    }
    if (merged.length < Math.max(2, columns.length)) break;
    // A new column may only turn up near the start, or unrelated rows would be drawn in.
    if (many > 2 && merged.length > columns.length) break;
    if (row.segs.length > 1) {
      many++;
      to = i + 1;
    } else if (row.segs[0].x < merged[1][0] - 3 && i > from + 1 && rows[i - 1].segs.length < 2) break;
    columns = merged;
  }
  return many >= 3 ? { to, columns } : null;
}

/** Finds an empty strip with text running down both sides of it. */
function strip(rows: Row[], blocks: Box[], L: number, R: number) {
  for (let i = 0; i < rows.length; i++) {
    let best: { s: number; e: number; x: number } | null = null;
    for (let x = L + (R - L) * 0.18; x < L + (R - L) * 0.82; x += 3) {
      let j = i;
      const a: Seg[] = [],
        b: Seg[] = [];
      for (; j < rows.length; j++) {
        const row = rows[j];
        if (row.segs.some((s) => s.x < x + 4 && s.r > x - 4)) break;
        if (
          blocks.some(
            (k) => k[0] < x + 3 && k[2] > x - 3 && k[1] < row.y && k[3] > (rows[j - 1]?.y ?? k[1] - 1),
          )
        )
          break;
        for (const s of row.segs) (s.r <= x ? a : b).push(s);
      }
      if (a.length < 4 || b.length < 4) continue;
      const full = (l: Seg[]) => {
        // This side may hold more than one column.
        const cols: { x: number; r: number; of: Seg[] }[] = [];
        for (const s of [...l].sort((p, q) => p.x - q.x)) {
          const c = cols[cols.length - 1];
          if (c && s.x < c.r) {
            c.r = Math.max(c.r, s.r);
            c.of.push(s);
          } else cols.push({ x: s.x, r: s.r, of: [s] });
        }
        return cols.every(
          (c) =>
            c.r - c.x > 60 && c.of.filter((s) => s.r - s.x > (c.r - c.x) * 0.6).length >= c.of.length * 0.45,
        );
      };
      // Numbers and short words in rows are a table, not columns of reading text.
      if (!full(a) || !full(b)) continue;
      const near = (k: number) => rows[k + 1].y - rows[k].y < rows[k].size * 2;
      let s = rows.findIndex((r, k) => k >= i && r.segs.some((q) => q.x > x)),
        e = j;
      const s2 = rows.findIndex((r, k) => k >= i && r.segs.some((q) => q.r < x));
      s = Math.max(s, s2);
      while (s > i && near(s - 1)) s--;
      let end = Math.min(
        rows.findLastIndex((r, k) => k < j && r.segs.some((q) => q.x > x)),
        rows.findLastIndex((r, k) => k < j && r.segs.some((q) => q.r < x)),
      );
      while (end + 1 < j && near(end)) end++;
      e = end + 1;
      // The strip that runs furthest is the real space between columns.
      if (e - s >= 4 && e - s > (best ? best.e - best.s : 0)) best = { s, e, x };
    }
    if (best) return best;
  }
  return null;
}

export async function readLayout(p: PDFPageProxy, OPS: Record<string, number>): Promise<Page> {
  const vp = p.getViewport({ scale: 1 }),
    page: Box = [0, 0, vp.width, vp.height];
  const [list, notes] = await Promise.all([p.getOperatorList(), p.getAnnotations()]);
  const fonts = new Map<string, FontInfo | null>(),
    font = (id: string) => {
      if (!fonts.has(id)) {
        let f: FontInfo | null = null;
        try {
          f = p.commonObjs.get(id) as FontInfo;
        } catch {
          /* The page asks for a font it doesn't have. */
        }
        fonts.set(id, f);
      }
      return fonts.get(id)!;
    };
  let letters: Letter[] = [],
    lost = 0;
  const paths: Path[] = [],
    pictures: Picture[] = [],
    aside: { box: Box; plain: boolean }[] = [];
  follow(list, OPS, vp.transform, font, {
    letter: (l) => {
      if (!holds(page, (l.box[0] + l.box[2]) / 2, (l.box[1] + l.box[3]) / 2)) return;
      // Text on its side has no place in the lines of a Word page, so it is kept as a picture.
      if (Math.abs(l.to[1] - l.from[1]) > Math.abs(l.to[0] - l.from[0]) * 0.1 + 0.01) {
        if (l.text.trim()) aside.push({ box: l.box, plain: false });
      } else letters.push(l);
    },
    lost: () => lost++,
    path: (x) => paths.push(x),
    picture: (source, m, kind) => {
      const box = around([at(m, 0, 0), at(m, 1, 0), at(m, 0, 1), at(m, 1, 1)]);
      if (kind === 'many' || wide(box) < 3 || high(box) < 3 || !overlap(box, page)) return;
      // A picture that hangs over the edge of the page shows only in part.
      const cut = box[0] < -2 || box[1] < -2 || box[2] > page[2] + 2 || box[3] > page[3] + 2;
      const seen: Box = [
        Math.max(0, box[0]),
        Math.max(0, box[1]),
        Math.min(page[2], box[2]),
        Math.min(page[3], box[3]),
      ];
      pictures.push(kind === 'image' && !cut ? { box, source, m } : { box: seen });
    },
  });
  const seen = letters.filter((l) => l.text.trim()),
    scan = seen.length > 0 && seen.filter((l) => l.hidden).length > seen.length / 2;
  letters = inOrder(letters.filter((l) => l.hidden === scan));

  const { across, down, areas, dots, art } = shapes(paths, page);
  // A line just under some words is an underline.
  const under = across.filter((h) => {
    const on = seen.filter(
      (l) =>
        l.from[0] > h.a - 2 &&
        l.to[0] < h.b + 2 &&
        h.at - l.from[1] > -0.5 &&
        h.at - l.from[1] < l.size * 0.3,
    );
    return (
      on.length &&
      Math.min(...on.map((l) => l.from[0])) - h.a < 3 &&
      h.b - Math.max(...on.map((l) => l.to[0])) < 3
    );
  });
  const lines = across.filter((h) => !under.includes(h));

  // Drawings such as charts and logos: shapes that touch, kept as one picture.
  // The axes of a chart belong to it. The lines of a table don't.
  const ruled = tables(lines, down, [], page).filter((t) => t.cells.length > 1),
    axes = [
      ...lines.map((l) => ({ box: [l.a, l.at, l.b, l.at] as Box, plain: true, axis: true })),
      ...down.map((l) => ({ box: [l.at, l.a, l.at, l.b] as Box, plain: true, axis: true })),
    ].filter((a) => !ruled.some((t) => overlap(t.box, a.box, 1)));
  const words = pieces(letters, () => ({ font: '', size: 0, bold: false, italic: false, color: '' }), []);
  const drawn = groups<{ box: Box; plain: boolean; axis?: boolean }>(
    [
      // A slanting line across a cell can't be kept, but it must not turn the cell into a picture.
      ...art.filter((a) => !(a.line && ruled.some((t) => overlap(t.box, a.box)))),
      ...aside,
      ...axes,
    ],
    3,
  )
    .filter((g) => g.of.some((x) => !x.plain))
    .map((g) => {
      if (!g.of.some((x) => x.axis)) return g;
      // Short words in a row under a chart, or in a column on its left, are its labels.
      const [l, t, r, b] = g.box,
        brief = words.filter((w) => w.text.length < 14),
        below = brief.filter((w) => w.x > l - 12 && w.r < r + 12 && w.y > b && w.y - w.size < b + 10),
        aside = brief.filter((w) => w.r <= l + 1 && w.r > l - 16 && w.y > t - 6 && w.y < b + 8);
      const more = [...(below.length > 1 ? below : []), ...(aside.length > 1 ? aside : [])];
      return {
        ...g,
        box: more.reduce((k, w) => join(k, [w.x, w.y - w.size, w.r, w.y + w.size * 0.25]), g.box),
      };
    })
    .filter(
      (g) => wide(g.box) > 9 && high(g.box) > 9 && wide(g.box) * high(g.box) < vp.width * vp.height * 0.6,
    )
    .filter((g) => letters.filter((l) => holds(g.box, l.from[0], l.from[1])).length < 160)
    .map((g): Box => [g.box[0] - 1, g.box[1] - 1, g.box[2] + 1, g.box[3] + 1]);
  const inArt = (x: number, y: number) => drawn.some((b) => holds(b, x, y));
  letters = letters.filter((l) => !inArt((l.box[0] + l.box[2]) / 2, (l.box[1] + l.box[3]) / 2));
  for (const box of drawn) pictures.push({ box });
  const plain = areas.filter(
    (a) => !drawn.some((b) => holds(b, (a.box[0] + a.box[2]) / 2, (a.box[1] + a.box[3]) / 2)),
  );

  // Colour behind part of a line is a marker pen. Colour behind more than that is a cell.
  const pens = plain.filter((a) => {
      const on = letters.filter((l) => holds(a.box, (l.from[0] + l.to[0]) / 2, l.from[1] - l.size * 0.3));
      return (
        on.length > 0 &&
        high(a.box) < on[0].size * 1.45 &&
        on.every((l) => Math.abs(l.from[1] - on[0].from[1]) < 1)
      );
    }),
    grids = tables(
      lines.filter((l) => !inArt((l.a + l.b) / 2, l.at)),
      down.filter((l) => !inArt(l.at, (l.a + l.b) / 2)),
      plain.filter((a) => !pens.includes(a)),
      page,
    );
  const links = notes
    .filter((n) => n.subtype === 'Link' && /^(https?|mailto|tel):/i.test(n.url ?? n.unsafeUrl ?? ''))
    .map((n) => ({
      url: String(n.url ?? n.unsafeUrl),
      box: around([at(vp.transform, n.rect[0], n.rect[1]), at(vp.transform, n.rect[2], n.rect[3])]),
    }));
  const style = (l: Letter): Omit<Run, 'text'> => {
    const f = font(l.font),
      n = f?.name ?? '',
      x = (l.from[0] + l.to[0]) / 2,
      y = l.from[1] - l.size * 0.3;
    return {
      font: family(f),
      size: l.size,
      bold: /bold|black|heavy|semib/i.test(n) || !!f?.bold || !!f?.black,
      italic: /ital|obliq/i.test(n) || !!f?.italic,
      color: scan || !/^#[0-9a-f]{6}$/i.test(l.color) ? '#000000' : l.color,
      underline:
        under.some((h) => h.a < x && h.b > x && h.at - l.from[1] > -0.5 && h.at - l.from[1] < l.size * 0.3) ||
        undefined,
      shade: pens.find((a) => holds(a.box, x, y))?.color,
      link: links.find((a) => holds(a.box, x, y))?.url,
    };
  };
  let segs = pieces(letters, style, down);
  for (const d of dots) {
    const s = segs.find(
      (q) =>
        q.x > d[2] - 1 &&
        q.x - d[2] < 26 &&
        d[1] > q.y - q.size &&
        d[3] < q.y + 1 &&
        !segs.some((o) => o !== q && Math.abs(o.y - q.y) < 2 && o.r < q.x && o.r > d[2]),
    );
    if (s) s.dot = true;
  }

  for (const t of grids)
    for (const s of segs) {
      const y = s.y - s.size * 0.3,
        c = t.cells.find(
          (k) =>
            holds(k.box, Math.max(s.x + 1, Math.min((s.x + s.r) / 2, k.box[2])), y) && s.x > k.box[0] - 3,
        );
      if (c) c.segs.push(s);
    }
  // Empty boxes with one cell are frames or decoration, unless a visitor would see a blank to fill in.
  const kept = grids.filter(
      (t) =>
        t.cells.some((c) => c.segs.length) ||
        (t.cells.length > 1 && high(t.box) > 8) ||
        (wide(t.box) > 12 && high(t.box) > 6),
    ),
    taken = new Set(kept.flatMap((t) => t.cells.flatMap((c) => c.segs)));
  segs = segs.filter((s) => !taken.has(s));

  // A picture behind words stays behind them. One beside words has the words flow around it.
  const all = [...segs, ...taken];
  const behind = (b: Box) =>
    all.some((s) => holds(b, (s.x + s.r) / 2, s.y - s.size * 0.3)) || kept.some((t) => overlap(b, t.box, -3));
  const beside = (b: Box) => all.some((s) => s.y > b[1] + 2 && s.y - s.size * 0.6 < b[3] - 2);
  const floats: Page['floats'] = [],
    blocks: Picture[] = [];
  for (const x of pictures) {
    const whole = wide(x.box) * high(x.box) > vp.width * vp.height * 0.8;
    if (scan && whole) continue;
    if (behind(x.box)) floats.push({ picture: x, behind: true });
    else if (
      beside(x.box) ||
      pictures.some((o) => o !== x && overlap(o.box, x.box, -2)) ||
      pictures.some((o) => o !== x && o.box[1] < x.box[3] - 4 && o.box[3] > x.box[1] + 4)
    )
      floats.push({ picture: x, behind: false });
    else blocks.push(x);
  }
  for (const f of floats)
    if (!f.behind)
      for (const s of segs)
        if (s.y > f.picture.box[1] && s.y - s.size < f.picture.box[3] && s.r <= f.picture.box[0] + 2)
          s.stop = Math.min(s.stop ?? Infinity, f.picture.box[0] - 6);
  const inside = new Set(grids.flatMap((t) => (kept.includes(t) ? [t.box] : [])));
  const rules = lines.filter(
    (h) =>
      h.b - h.a > 20 &&
      !inArt((h.a + h.b) / 2, h.at) &&
      ![...inside].some((b) => holds([b[0] - 3, b[1] - 3, b[2] + 3, b[3] + 3], (h.a + h.b) / 2, h.at)),
  );

  type Thing = { box: Box } & ({ table: Table } | { picture: Picture } | { rule: Line });
  const things: Thing[] = [
    ...kept.map((table) => ({ box: table.box, table })),
    ...blocks.map((picture) => ({ box: picture.box, picture })),
    ...rules.map((rule) => ({ box: [rule.a, rule.at, rule.b, rule.at] as Box, rule })),
  ];
  const extent = [...segs.map((s): Box => [s.x, s.y - s.size, s.r, s.y]), ...things.map((t) => t.box)];
  if (!extent.length)
    return { width: vp.width, height: vp.height, margins: [36, 36, 36, 36], bands: [], floats, scan, lost };
  const edge = extent.reduce(join),
    L = Math.max(0, edge[0]),
    R = Math.min(vp.width, edge[2] + 1),
    top = Math.max(0, edge[1]);

  /** Everything between two heights in one column, from top to bottom. */
  const flow = (rows: Row[], stuff: Thing[], l: number, r: number, from: number) => {
    const items: Item[] = [],
      // A wide table or picture must not widen the text around it.
      l2 = Math.min(r, ...rows.map((q) => q.segs[0].x)),
      r2 = Math.min(r, Math.max(l, ...rows.map((q) => q.segs[q.segs.length - 1].r + 1)));
    let cursor = from,
      i = 0;
    const text = (to: number) => {
      while (i < to) {
        const t = bare(rows.slice(0, to), i);
        let end = t ? i : to;
        if (!t)
          for (let k = i + 1; k < to; k++)
            if (rows[k].segs.length > 1 && bare(rows.slice(0, to), k)) {
              end = k;
              break;
            }
        if (end > i) {
          const q = paragraphs(rows.slice(i, end), l, r, cursor, l2, r2);
          items.push(...q.list);
          cursor = q.bottom;
          i = end;
        }
        if (t) {
          grid(plainTable(rows.slice(i, t.to), t.columns, r));
          i = t.to;
        }
      }
    };
    const grid = (t: Table) => {
      items.push({
        kind: 'table',
        before: Math.max(0, t.box[1] - cursor),
        left: t.box[0] - l,
        widths: t.xs.slice(1).map((x, k) => x - t.xs[k]),
        rows: t.ys.slice(1).map((y, k) => ({
          height: y - t.ys[k],
          cells: t.cells
            .filter((c) => c.r === k)
            .map((c) => {
              const pad = 2,
                own = rowsOf(c.segs),
                x0 = c.box[0] + pad,
                x1 = c.box[2] - pad;
              return {
                col: c.c,
                cols: c.cs,
                rows: c.rs,
                fill: c.fill,
                sides: c.sides,
                blocks: inCell(paragraphs(own, x0, x1, c.box[1]).list, own, x0, x1),
              };
            }),
        })),
      });
      cursor = t.box[3];
    };
    for (const t of [...stuff].sort((a, b) => a.box[1] - b.box[1])) {
      const k = rows.findIndex((q, n) => n >= i && q.y > t.box[1] + 1);
      text(k < 0 ? rows.length : k);
      if ('table' in t) grid(t.table);
      else if ('picture' in t) {
        items.push({
          kind: 'picture',
          before: Math.max(0, t.box[1] - cursor),
          left: t.box[0] - l,
          picture: t.picture,
        });
        cursor = t.box[3];
      } else {
        items.push({
          kind: 'rule',
          before: Math.max(0, t.box[1] - cursor),
          left: t.box[0] - l,
          right: r - t.box[2],
          side: { color: t.rule.color, width: t.rule.width },
          top: t.box[1],
          end: t.box[3] + 1,
        });
        cursor = Math.max(cursor, t.box[3]) + 1;
      }
    }
    text(rows.length);
    return { items, bottom: cursor };
  };

  const bands: Band[] = [];
  let rest = rowsOf(segs),
    stuff = things,
    cursor = top;
  while (rest.length || stuff.length) {
    const cut = strip(
      rest,
      things.map((t) => t.box),
      L,
      R,
    );
    if (!cut) {
      bands.push({ columns: [{ width: R - L, gap: 0, items: flow(rest, stuff, L, R, cursor).items }] });
      break;
    }
    const start = rest[cut.s].y - rest[cut.s].size,
      stop = cut.e < rest.length ? rest[cut.e].y - rest[cut.e].size : Infinity,
      over = rest.slice(0, cut.s),
      // Pictures that reach up beside the first lines belong to the columns.
      up = stuff.filter((t) => t.box[3] <= start + 4);
    if (over.length || up.length) {
      const f = flow(over, up, L, R, cursor);
      bands.push({ columns: [{ width: R - L, gap: 0, items: f.items }] });
      cursor = f.bottom;
    }
    // Either side of the strip may have a strip of its own.
    const mid = rest.slice(cut.s, cut.e),
      among = stuff.filter((t) => !up.includes(t) && t.box[1] < stop),
      split = (part: Row[], l: number, r: number, deep: number): [number, number][] => {
        const again =
          deep < 3
            ? strip(
                part,
                among.map((t) => t.box),
                l,
                r,
              )
            : null;
        return again
          ? [
              ...split(side(part, l, again.x), l, again.x, deep + 1),
              ...split(side(part, again.x, r), again.x, r, deep + 1),
            ]
          : [[l, r]];
      },
      side = (part: Row[], l: number, r: number) =>
        part.flatMap((q) => {
          const segs = q.segs.filter((s) => (s.x + s.r) / 2 >= l && (s.x + s.r) / 2 < r);
          // A heading in the next column must not lend its size to this line.
          return segs.length ? [{ y: segs[0].y, size: Math.max(...segs.map((s) => s.size)), segs }] : [];
        });
    const columns = [
      ...split(side(mid, L - 9, cut.x), L, cut.x, 1),
      ...split(side(mid, cut.x, R + 9), cut.x, R, 1),
    ]
      .map(([l, r]) => {
        const own = side(mid, l - 0.01, r + 0.01),
          mine = among.filter((t) => (t.box[0] + t.box[2]) / 2 >= l && (t.box[0] + t.box[2]) / 2 < r),
          b = [...own.flatMap((q) => q.segs.map((s): Box => [s.x, 0, s.r, 0])), ...mine.map((t) => t.box)];
        return { own, mine, l: Math.min(...b.map((k) => k[0])), r: Math.max(...b.map((k) => k[2])) + 1 };
      })
      .filter((c) => c.own.length || c.mine.length);
    let low = cursor;
    bands.push({
      columns: columns.map((c, i) => {
        const f = flow(c.own, c.mine, c.l, c.r, cursor);
        low = Math.max(low, f.bottom);
        return {
          width: c.r - c.l,
          gap: i + 1 < columns.length ? Math.max(4, columns[i + 1].l - c.r) : 0,
          items: f.items,
        };
      }),
    });
    cursor = low;
    rest = rest.slice(cut.e);
    stuff = stuff.filter((t) => !up.includes(t) && !among.includes(t));
  }
  return {
    width: vp.width,
    height: vp.height,
    margins: [L, top, Math.max(0, vp.width - R), Math.max(8, Math.min(28, vp.height - edge[3] - 30))],
    bands,
    floats,
    scan,
    lost,
  };
}
/** Figures in a table are lined up by eye: near the right side means right, near the middle means centred. */
function inCell(list: Para[], rows: Row[], l: number, r: number): Para[] {
  const x = Math.min(...rows.map((q) => q.segs[0].x)),
    e = Math.max(...rows.map((q) => q.segs[q.segs.length - 1].r)),
    a = x - l,
    b = r - e;
  if (!rows.length || list.some((p) => p.bullet || p.tabs.length)) return list;
  const align = a > 8 && b < 8 && a > b * 2.5 ? 'right' : a > 5 && Math.abs(a - b) < 5 ? 'center' : null;
  return align
    ? list.map((p) => ({
        ...p,
        align,
        left: 0,
        right: align === 'right' ? Math.max(0, b - 0.5) : 0,
        first: 0,
      }))
    : list;
}
/** A table without lines, written as one with no lines showing. */
function plainTable(rows: Row[], columns: [number, number][], R: number): Table {
  const xs = columns.map((c, i) => (i ? Math.max((columns[i - 1][1] + c[0]) / 2, c[0] - 8) : c[0] - 2));
  xs.push(Math.max(columns[columns.length - 1][1] + 3, Math.min(R, columns[columns.length - 1][1] + 24)));
  // A line that has nothing in the first column carries on the row above it.
  const heads = rows.filter((q, i) => !i || q.segs[0].x < columns[1][0] - 3);
  const ys = heads.map((q, i) => {
    if (!i) return q.y - q.size;
    const above = rows[rows.indexOf(q) - 1];
    return Math.max(above.y + above.size * 0.25, q.y - q.size * 1.05);
  });
  const z = rows[rows.length - 1];
  ys.push(z.y + z.size * 0.3);
  const cells: Table['cells'] = [];
  heads.forEach((_, r) =>
    columns.forEach((_c, c) => {
      const box: Box = [xs[c], ys[r], xs[c + 1], ys[r + 1]];
      cells.push({
        r,
        c,
        rs: 1,
        cs: 1,
        box,
        sides: [null, null, null, null],
        segs: rows
          .flatMap((q) => q.segs)
          .filter((s) => s.x >= box[0] && s.x < box[2] && s.y > box[1] && s.y <= box[3]),
      });
    }),
  );
  return { box: [xs[0], ys[0], xs[xs.length - 1], ys[ys.length - 1]], xs, ys, cells };
}
/** Lines at the top or bottom that come back on other pages, but for their numbers, become headers and footers. */
export function edges(pages: Page[]) {
  const same = (i: Para | Rule) =>
    i.kind === 'rule'
      ? '-'
      : i.runs
          .map((r) => r.text)
          .join('')
          // "Chapter 1" and "Chapter 2" in large letters are headings, not a header with a page number.
          .replace(/\d+/g, (n) => (i.size > 14 ? n : '#'))
          .trim();
  for (const where of ['header', 'footer'] as const) {
    const top = where === 'header';
    const found = pages.map((p) => {
      const list: (Para | Rule)[] = [];
      const band = p.bands[top ? 0 : p.bands.length - 1];
      if (band?.columns.length !== 1) return list;
      const items = [...band.columns[0].items];
      if (!top) items.reverse();
      for (const i of items) {
        if (i.kind !== 'p' && i.kind !== 'rule') break;
        if (list.length === 5 || (top ? i.end > p.height * 0.15 : i.top < p.height * 0.85)) break;
        list.push(i);
      }
      return list;
    });
    const seen = new Map<string, number>();
    for (const list of found) for (const k of new Set(list.map(same))) seen.set(k, (seen.get(k) ?? 0) + 1);
    const enough = Math.max(2, pages.length * 0.3);
    pages.forEach((p, n) => {
      const list = found[n],
        stop = list.findIndex((i) => seen.get(same(i))! < enough),
        keep = stop < 0 ? list : list.slice(0, stop);
      if (!keep.some((i) => i.kind === 'p')) return;
      const column = p.bands[top ? 0 : p.bands.length - 1].columns[0];
      column.items = column.items.filter((i) => !keep.includes(i as Para));
      if (!top) keep.reverse();
      p[where] = keep;
      if (!column.items.length) p.bands.splice(top ? 0 : p.bands.length - 1, 1);
    });
  }
}
export const letterCount = (p: Page) => {
  const of = (i: Item): number =>
    i.kind === 'p'
      ? room(i.runs)
      : i.kind === 'table'
        ? i.rows.flatMap((r) => r.cells.flatMap((c) => c.blocks)).reduce((n, b) => n + room(b.runs), 0)
        : 0;
  return [
    ...(p.header ?? []),
    ...(p.footer ?? []),
    ...p.bands.flatMap((b) => b.columns.flatMap((c) => c.items)),
  ].reduce((n, i) => n + of(i), 0);
};
