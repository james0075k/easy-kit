/** left, top, right, bottom in PDF points from the top left corner, as the page is seen on screen. */
export type Box = [number, number, number, number];
export type M = ArrayLike<number>;
type Point = [number, number];
export interface FontInfo {
  name?: string;
  fontMatrix?: number[];
  vertical?: boolean;
  bold?: boolean;
  black?: boolean;
  italic?: boolean;
  isSerifFont?: boolean;
  isMonospace?: boolean;
}
export interface Letter {
  text: string;
  box: Box;
  /** Where the letter starts and ends along its line. */
  from: Point;
  to: Point;
  size: number;
  font: string;
  color: string;
  /** Text that is there to be searched, not seen, as on a scan that went through OCR. */
  hidden: boolean;
}
export interface Path {
  points: Point[];
  curved: boolean;
  fill: string | null;
  stroke: string | null;
  width: number;
}
export interface Sink {
  letter?: (l: Letter) => void;
  /** A letter that is drawn, but that the file gives no text for. Common for joined Nepali and Hindi letters. */
  lost?: () => void;
  path?: (p: Path) => void;
  /** `m` places a picture that is one unit wide and high. `source` is an id, or the picture itself. */
  picture?: (source: unknown, m: number[], kind: 'image' | 'mask' | 'many') => void;
}
interface RawGlyph {
  unicode: string;
  width: number;
  isSpace: boolean;
  vmetric?: number[];
}

export const times = (a: M, b: M): number[] => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];
export const at = (m: M, x: number, y: number): Point => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];
export const around = (points: Point[]): Box => {
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    b[0] = Math.min(b[0], x);
    b[1] = Math.min(b[1], y);
    b[2] = Math.max(b[2], x);
    b[3] = Math.max(b[3], y);
  }
  return b;
};
/** Letters joined into one shape, such as ﬁ, become separate letters. Marks nobody sees are dropped. */
export const tidy = (s: string) =>
  s.normalize('NFKC').replace(/[\u0000-\u0008\u000e-\u001f\u00ad\u0300-\u036f\u200b\u2060\ufeff]/g, '');

/**
 * The short i of Nepali and Hindi is drawn before its consonant but written after it.
 * A PDF lists letters as they are drawn, so this puts them back in reading order.
 */
export function inOrder(letters: Letter[]): Letter[] {
  if (!letters.some((l) => l.text === 'ि')) return letters;
  const out: Letter[] = [];
  for (let i = 0; i < letters.length; i++) {
    let l = letters[i];
    if (l.text === 'ि') {
      let text = '',
        j = i + 1;
      while (
        j < letters.length &&
        /^[\u0915-\u0939\u0958-\u095f]/.test(letters[j].text) &&
        (!text || text.endsWith('्'))
      ) {
        text += letters[j].text;
        while (letters[j + 1] && /^[़्]$/.test(letters[j + 1].text)) text += letters[++j].text;
        j++;
      }
      if (text) {
        const all = letters.slice(i, j);
        l = {
          ...l,
          text: `${text}ि`,
          to: all[all.length - 1].to,
          box: around(
            all.flatMap((x): Point[] => [
              [x.box[0], x.box[1]],
              [x.box[2], x.box[3]],
            ]),
          ),
        };
        i = j - 1;
      }
    }
    out.push(l);
  }
  return out;
}

/**
 * Follows a page's drawing instructions the way pdf.js does when it paints, and tells where everything lands.
 * The text layer of pdf.js only gives the place of whole pieces of text, which is not exact enough
 * to cover a secret or to rebuild a layout.
 */
export function follow(
  list: { fnArray: number[]; argsArray: unknown[] },
  OPS: Record<string, number>,
  view: M,
  font: (id: string) => FontInfo | null,
  sink: Sink,
) {
  let s = {
    m: Array.from(view),
    font: '',
    fm: [0.001, 0, 0, 0.001, 0, 0],
    size: 0,
    dir: 1,
    vertical: false,
    char: 0,
    word: 0,
    scale: 1,
    leading: 0,
    rise: 0,
    mode: 0,
    fill: '#000000',
    stroke: '#000000',
    width: 1,
  };
  const stack: (typeof s)[] = [];
  let tm: M = [1, 0, 0, 1, 0, 0],
    x = 0,
    y = 0,
    lineX = 0,
    lineY = 0;
  const save = () => stack.push({ ...s });
  const restore = () => {
    s = stack.pop() ?? s;
  };
  const move = (dx: number, dy: number) => {
    x = lineX += dx;
    y = lineY += dy;
  };
  const show = (glyphs: (RawGlyph | number)[]) => {
    const unit = s.size * s.fm[0],
      h = s.scale * s.dir,
      m = times(times(s.m, tm), [1, 0, 0, 1, x, y + s.rise]),
      // The height of a line of text, whatever units the font uses.
      tall = Math.abs(s.fm[0]) > 0.0005 && Math.abs(s.fm[0]) < 0.002 ? s.size : Math.abs(unit) * 1000,
      size = (tall > s.size * 4 ? s.size : tall) * Math.hypot(m[2], m[3]),
      em = size / (Math.hypot(m[2], m[3]) || 1);
    let along = 0;
    for (const g of glyphs) {
      if (typeof g === 'number') {
        along += ((s.vertical ? 1 : -1) * g * s.size) / 1000;
        continue;
      }
      const gap = (g.isSpace ? s.word : 0) + s.char,
        low = -0.27 * em * s.dir,
        high = 0.97 * em * s.dir;
      let step: number, box: Box, from: Point, to: Point;
      if (s.vertical && g.vmetric) {
        const [w1, vx, vy] = g.vmetric;
        step = -w1 * unit;
        const left = -vx * unit * h,
          base = -(along + vy * unit);
        box = around([
          at(m, left, base + low),
          at(m, left + g.width * unit * h, base + low),
          at(m, left, base + high),
          at(m, left + g.width * unit * h, base + high),
        ]);
        from = at(m, 0, -along);
        to = at(m, 0, -(along + step + s.char * s.dir));
      } else {
        step = g.width * unit;
        const a = along * h,
          b = (along + step) * h;
        box = around([at(m, a, low), at(m, b, low), at(m, a, high), at(m, b, high)]);
        from = at(m, a, 0);
        // Spaced-out letters still make one word, so that space counts as part of the letter.
        to = at(m, b + s.char * s.dir * h, 0);
      }
      if (!g.isSpace && /^[\u0000-\u0008\u000e-\u001f\ufffd]+$/.test(g.unicode)) sink.lost?.();
      const text = tidy(g.unicode);
      if (text)
        sink.letter?.({ text, box, from, to, size, font: s.font, color: s.fill, hidden: s.mode === 3 });
      along += step + gap * s.dir;
    }
    if (s.vertical) y -= along;
    else x += along * h;
  };
  const path = (op: number, data: M | null | undefined) => {
    if (!sink.path || !data || typeof data.length !== 'number') return;
    const both = [OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(op),
      fill = both || op === OPS.fill || op === OPS.eoFill,
      stroke = both || op === OPS.stroke || op === OPS.closeStroke;
    if (!fill && !stroke) return;
    const width = s.width * Math.sqrt(Math.abs(s.m[0] * s.m[3] - s.m[1] * s.m[2]));
    let points: Point[] = [],
      curved = false;
    const end = () => {
      if (points.length > 1)
        sink.path!({ points, curved, fill: fill ? s.fill : null, stroke: stroke ? s.stroke : null, width });
      points = [];
      curved = false;
    };
    // 0 moves, 1 draws a line, 2 and 3 draw curves, 4 closes the shape.
    for (let i = 0; i < data.length;) {
      const kind = data[i++];
      if (kind === 4) {
        if (points.length) points.push(points[0]);
        continue;
      }
      const n = kind === 2 ? 6 : kind === 3 ? 4 : 2;
      if (kind === 0) end();
      else if (kind > 1) curved = true;
      for (let j = 0; j < n; j += 2) points.push(at(s.m, data[i + j], data[i + j + 1]));
      i += n;
    }
    end();
  };
  list.fnArray.forEach((fn, i) => {
    const a = (list.argsArray[i] ?? []) as never[] as number[];
    switch (fn) {
      case OPS.save:
      case OPS.beginGroup:
        return void save();
      case OPS.restore:
      case OPS.endGroup:
      case OPS.paintFormXObjectEnd:
        return restore();
      case OPS.transform:
        s.m = times(s.m, a);
        return;
      case OPS.paintFormXObjectBegin:
        save();
        if (a[0]) s.m = times(s.m, a[0] as unknown as M);
        return;
      case OPS.beginAnnotation:
        // Form answers and stamps are drawn from the page's own corner.
        stack.length = 0;
        s = { ...s, m: times(times(view, a[2] as unknown as M), a[3] as unknown as M) };
        s.char = s.word = s.rise = s.leading = s.mode = 0;
        s.scale = s.width = 1;
        s.fill = s.stroke = '#000000';
        return;
      case OPS.setFillRGBColor:
        s.fill = String(a[0]);
        return;
      case OPS.setStrokeRGBColor:
        s.stroke = String(a[0]);
        return;
      case OPS.setLineWidth:
        s.width = a[0];
        return;
      case OPS.beginText:
        tm = [1, 0, 0, 1, 0, 0];
        x = y = lineX = lineY = 0;
        return;
      case OPS.setTextMatrix:
        tm = (a.length === 1 ? a[0] : a) as unknown as M;
        x = y = lineX = lineY = 0;
        return;
      case OPS.setTextRenderingMode:
        s.mode = a[0];
        return;
      case OPS.setCharSpacing:
        s.char = a[0];
        return;
      case OPS.setWordSpacing:
        s.word = a[0];
        return;
      case OPS.setHScale:
        s.scale = a[0] / 100;
        return;
      case OPS.setLeading:
        s.leading = -a[0];
        return;
      case OPS.setTextRise:
        s.rise = a[0];
        return;
      case OPS.setFont: {
        s.font = a[0] as unknown as string;
        const f = font(s.font);
        s.fm = f?.fontMatrix ?? [0.001, 0, 0, 0.001, 0, 0];
        s.vertical = !!f?.vertical;
        s.size = Math.abs(a[1]);
        s.dir = a[1] < 0 ? -1 : 1;
        return;
      }
      case OPS.moveText:
        return move(a[0], a[1]);
      case OPS.setLeadingMoveText:
        s.leading = a[1];
        return move(a[0], a[1]);
      case OPS.nextLine:
        return move(0, s.leading);
      case OPS.showText:
        return show(a[0] as unknown as (RawGlyph | number)[]);
      case OPS.constructPath:
        return path(a[0], (a[1] as unknown as M[] | null)?.[0]);
      case OPS.paintImageXObject:
      case OPS.paintInlineImageXObject:
        return sink.picture?.(a[0], s.m, 'image');
      case OPS.paintImageMaskXObject:
        return sink.picture?.(a[0], s.m, 'mask');
      case OPS.paintImageXObjectRepeat:
      case OPS.paintImageMaskXObjectRepeat:
      case OPS.paintImageMaskXObjectGroup:
      case OPS.paintInlineImageXObjectGroup:
        return sink.picture?.(a[0], s.m, 'many');
    }
  });
}
