import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import {
  around,
  at,
  follow,
  inOrder,
  tidy,
  type Box,
  type FontInfo,
  type Letter as Glyph,
} from './pdf-draw.ts';

export type Want = { kind: 'text'; text: string; whole?: boolean } | { kind: 'email' | 'phone' | 'card' };
export interface Found {
  page: number;
  before: string;
  text: string;
  after: string;
  /** Set when the words are not printed on the page itself. */
  hidden?: 'form field' | 'comment' | 'link address';
  /** One box for each line the match covers. */
  boxes: Box[];
}
/** Text in one reading order. `plain` is `raw` without accents, letter by letter, so positions agree. */
interface Stream {
  raw: string;
  plain: string;
  /** Four numbers for each letter, and the line it is on. Spaces we added have line -1. */
  boxes: Float32Array;
  lines: Int32Array;
}
export interface PageText {
  page: number;
  streams: Stream[];
  notes: { text: string; hidden: NonNullable<Found['hidden']>; box: Box }[];
  /** The page shows something, but it is a picture or can't be read as text. */
  unread: boolean;
  /** Some letters are drawn without saying which letters they are, so a search can miss words. */
  gaps: boolean;
}
/** One letter in, one letter out: no accents, and Nepali digits as 0 to 9. */
const simple = (c: string) => {
  if (c >= '०' && c <= '९') return String.fromCharCode(c.charCodeAt(0) - 0x0966 + 48);
  if (/[\u2010-\u2015\u2212]/.test(c)) return '-';
  if (/[\u2018\u2019]/.test(c)) return "'";
  const d = c.normalize('NFD');
  return d.length > 1 && /^[\u0300-\u036f]+$/.test(d.slice(1)) ? d[0] : c;
};
const plainOf = (s: string) => Array.from({ length: s.length }, (_, i) => simple(s[i])).join('');

/** Joins letters into words and lines by looking at the space between them. */
function stream(glyphs: Glyph[], lineBreak: string): Stream {
  let raw = '',
    line = 0;
  const boxes: number[] = [],
    lines: number[] = [];
  const add = (text: string, box: Box | null) => {
    raw += text;
    for (let i = 0; i < text.length; i++) {
      boxes.push(...(box ?? [0, 0, 0, 0]));
      lines.push(box ? line : -1);
    }
  };
  let last: Glyph | null = null,
    dir = [1, 0];
  for (const g of glyphs) {
    if (last) {
      // Some programs draw each letter twice to make it look bold.
      if (
        g.text === last.text &&
        Math.hypot(g.from[0] - last.from[0], g.from[1] - last.from[1]) < g.size * 0.12
      )
        continue;
      const len = Math.hypot(last.to[0] - last.from[0], last.to[1] - last.from[1]);
      if (len > 0) dir = [(last.to[0] - last.from[0]) / len, (last.to[1] - last.from[1]) / len];
      const dx = g.from[0] - last.to[0],
        dy = g.from[1] - last.to[1],
        ahead = dx * dir[0] + dy * dir[1],
        aside = Math.abs(dx * dir[1] - dy * dir[0]),
        size = Math.max(g.size, last.size);
      if (aside > size * 0.45 || ahead < -size * 0.6) {
        line++;
        add(lineBreak, null);
      } else if (ahead > size * 1.6) {
        line++;
        add('\t', null);
      } else if (ahead > size * 0.17 && !/\s$/.test(raw) && !/^\s/.test(g.text)) add(' ', null);
    }
    add(g.text, g.box);
    last = g;
  }
  return { raw, plain: plainOf(raw), boxes: new Float32Array(boxes), lines: new Int32Array(lines) };
}
/** The same letters sorted by where they are, for files that draw them out of order. */
function byPlace(glyphs: Glyph[]): Glyph[] {
  const groups = new Map<number, { g: Glyph; along: number; across: number }[]>();
  let angle = 0;
  for (const g of glyphs) {
    const dx = g.to[0] - g.from[0],
      dy = g.to[1] - g.from[1];
    if (dx || dy) angle = Math.atan2(dy, dx);
    const key = Math.round((angle * 180) / Math.PI),
      c = Math.cos(angle),
      n = Math.sin(angle);
    const list = groups.get(key) ?? [];
    groups.set(key, list);
    list.push({ g, along: g.from[0] * c + g.from[1] * n, across: g.from[1] * c - g.from[0] * n });
  }
  const out: Glyph[] = [];
  for (const list of groups.values()) {
    list.sort((a, b) => a.across - b.across);
    for (let i = 0; i < list.length;) {
      let j = i + 1;
      while (j < list.length && list[j].across - list[j - 1].across < list[j].g.size * 0.2) j++;
      out.push(
        ...list
          .slice(i, j)
          .sort((a, b) => a.along - b.along)
          .map((x) => x.g),
      );
      i = j;
    }
  }
  return out;
}

export async function readPage(p: PDFPageProxy, OPS: Record<string, number>): Promise<PageText> {
  const vp = p.getViewport({ scale: 1 });
  const [list, notes] = await Promise.all([p.getOperatorList(), p.getAnnotations()]);
  let glyphs: Glyph[] = [];
  let lost = 0,
    shapes = 0,
    pictures = 0,
    covered = 0;
  follow(
    list,
    OPS,
    vp.transform,
    (id) => {
      try {
        return p.commonObjs.get(id) as FontInfo;
      } catch {
        return null;
      }
    },
    {
      letter: (l) => glyphs.push(l),
      lost: () => lost++,
      path: () => shapes++,
      picture: (_, m, kind) => {
        pictures++;
        if (kind !== 'many') covered += Math.abs(m[0] * m[3] - m[1] * m[2]);
      },
    },
  );
  glyphs = inOrder(glyphs);
  const a = stream(glyphs, '\n'),
    // This break matches nothing, so a phrase is never joined across two columns here.
    b = stream(byPlace(glyphs), '\u0001'),
    bare = (s: string) => s.replace(/[\s\u0001]+/g, '');
  const count = bare(a.raw).length,
    // Fonts without a proper letter table give private or unknown characters.
    odd = (a.raw.match(/[\ue000-\uf8ff\ufffd]/g) ?? []).length;
  const said: PageText['notes'] = [];
  for (const n of notes) {
    if (n.subtype === 'Popup' || !n.rect) continue;
    const box = around([at(vp.transform, n.rect[0], n.rect[1]), at(vp.transform, n.rect[2], n.rect[3])]);
    const add = (text: unknown, hidden: NonNullable<Found['hidden']>) => {
      const t = Array.isArray(text) ? text.join('\n') : text;
      if (typeof t === 'string' && t.trim()) said.push({ text: t, hidden, box });
    };
    if (n.subtype === 'Widget') {
      add(n.fieldValue, 'form field');
      add(n.alternativeText, 'form field');
    } else {
      add(n.contentsObj?.str, 'comment');
      add(n.titleObj?.str, 'comment');
      add(n.unsafeUrl ?? n.url, 'link address');
    }
  }
  return {
    page: p.pageNumber - 1,
    streams: bare(a.raw) === bare(b.raw) ? [a] : [a, b],
    notes: said,
    gaps: lost > 0,
    unread:
      count === 0
        ? pictures > 0 || shapes > 20
        : odd > count / 2 || (covered > vp.width * vp.height * 0.5 && count < 60),
  };
}
/** Reads every page once. The result answers any number of searches. */
export async function readPages(
  doc: PDFDocumentProxy,
  tick: (done: number) => void,
  signal: AbortSignal,
): Promise<PageText[]> {
  const { OPS } = await import('pdfjs-dist'),
    out: PageText[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    signal.throwIfAborted();
    const p = await doc.getPage(i);
    out.push(await readPage(p, OPS));
    if (doc.numPages > 20) p.cleanup();
    tick(i / doc.numPages);
  }
  return out;
}

const luhn = (d: string) =>
  [...d].reverse().reduce((n, c, i) => {
    const x = Number(c) * (i % 2 ? 2 : 1);
    return n + (x > 9 ? x - 9 : x);
  }, 0) %
    10 ===
  0;
const isCard = (s: string) => {
  const d = s.replace(/\D/g, '');
  // Any number in four groups of four is shown, as people write cards that way, typing mistakes included.
  return (
    d.length >= 13 &&
    d.length <= 19 &&
    s.split('\n').length < 3 &&
    (luhn(d) || /^\d{4}([ \n-])\d{4}[ \n-]\d{4}[ \n-]\d{4}$/.test(s))
  );
};
const isPhone = (s: string) => {
  const d = s.replace(/\D/g, '').length;
  if (d > 15 || d < 7) return false;
  if (/^(\+|00)/.test(s)) return d >= 8;
  const t = s.trim();
  if (/^\d{4}([-/. ])\d{1,2}\1\d{1,2}$/.test(t) || /^\d{1,2}([-/. ])\d{1,2}\1\d{4}$/.test(t)) return false; // dates
  if (/^(19|20)\d\d ?[-/] ?(19|20)\d\d$/.test(t) || /^\d+\.\d+$/.test(t)) return false; // years, amounts
  // Short numbers need the usual gap, or every seven-digit figure would count.
  return d >= 9 || /^\(?\d{2,4}\)?[ -]\d{3,4}([ -]?\d{2,4})?$/.test(t);
};
/** Finds the start and end of everything wanted in a piece of plain text. */
export function spans(plain: string, want: Want): [number, number][] {
  let re: RegExp,
    ok = (_: string) => true;
  if (want.kind === 'text') {
    const words = plainOf(tidy(want.text)).trim();
    if (!words) return [];
    const body = words
      .split(/\s+/)
      // A long word may be split over two lines with a hyphen.
      .map((w) => [...w].map((c) => c.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&')).join('(?:-\\n)?'))
      .join('\\s+');
    re = new RegExp(want.whole ? `(?<![\\p{L}\\p{M}\\p{N}])${body}(?![\\p{L}\\p{M}\\p{N}])` : body, 'giu');
  } else if (want.kind === 'email')
    re =
      /[\p{L}\p{N}._%+'-]*[\p{L}\p{N}_%+-]@\n?[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?(?:\.[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?)*/gu;
  else if (want.kind === 'card') {
    re = /(?<![\d.])\d(?:[ \n-]?\d){12,18}(?!\d)/g;
    ok = isCard;
  } else {
    re = /(?<![\p{L}\d.,/-])(?:\+ ?)?\(?\d(?:[ ().\/-]{0,3}\d){6,16}(?![\p{L}\d]|[.,-]\d)/gu;
    ok = (s) => isPhone(s) && !isCard(s);
  }
  return [...plain.matchAll(re)]
    .filter((m) => ok(m[0]))
    .map((m) => [m.index, m.index + m[0].length] as [number, number]);
}

const inside = (a: Box, b: Box) => {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]),
    h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  return w > 0 && h > 0 ? (w * h) / Math.max(0.01, (a[2] - a[0]) * (a[3] - a[1])) : 0;
};
/** True when `a` adds nothing to `b`. */
const covers = (b: Found, a: Found) =>
  a.page === b.page && a.boxes.every((x) => b.boxes.some((y) => inside(x, y) > 0.9));

/** A few whole words before and after a match, to show it in context. */
const lead = (s: string, from: number) =>
  from > 28 ? s.slice(from - 28, from).replace(/^\S*\s/, '… ') : s.slice(0, from);
const trail = (s: string, to: number) =>
  to + 28 < s.length ? s.slice(to, to + 28).replace(/\s\S*$/, ' …') : s.slice(to);

export function find(pages: PageText[], want: Want, already: Found[] = []): Found[] {
  const out: Found[] = [];
  const add = (f: Found) => {
    if (![...already, ...out].some((o) => covers(o, f))) out.push(f);
  };
  for (const p of pages) {
    const here: Found[] = [];
    for (const s of p.streams)
      for (const [from, to] of spans(s.plain, want)) {
        const boxes = new Map<number, Box>();
        for (let i = from; i < to; i++) {
          const n = s.lines[i];
          if (n < 0) continue;
          const [a, b, c, d] = s.boxes.subarray(i * 4, i * 4 + 4),
            o = boxes.get(n);
          boxes.set(
            n,
            o ? [Math.min(o[0], a), Math.min(o[1], b), Math.max(o[2], c), Math.max(o[3], d)] : [a, b, c, d],
          );
        }
        const flat = (t: string) => t.replace(/[\s\u0001]+/g, ' ');
        const pad = (b: Box): Box => {
          // Slanted letters lean out of their own space a little.
          const e = Math.min(b[2] - b[0], b[3] - b[1]) * 0.06 + 0.4;
          return [b[0] - e, b[1] - 0.4, b[2] + e, b[3] + 0.4];
        };
        here.push({
          page: p.page,
          before: flat(lead(s.raw, from)),
          text: flat(s.raw.slice(from, to)),
          after: flat(trail(s.raw, to)),
          boxes: [...boxes.values()].map(pad),
        });
      }
    here.forEach(add);
    for (const n of p.notes)
      for (const [from, to] of spans(plainOf(n.text), want)) {
        const text = n.text.slice(from, to);
        // A form answer or link is often printed on the page as well. One match is enough then.
        if (here.some((h) => h.text === text && h.boxes.some((b) => inside(b, n.box) > 0.5))) continue;
        const f: Found = {
          page: p.page,
          before: lead(n.text, from),
          text,
          after: trail(n.text, to),
          hidden: n.hidden,
          boxes: [n.box],
        };
        if (![...already, ...out].some((o) => o.hidden && o.text === text && covers(o, f))) out.push(f);
      }
  }
  return out;
}
