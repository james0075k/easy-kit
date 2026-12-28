import { baseName, formatBytes, type Output } from '../../lib/files.ts';
import { UserError, type Option, type Values } from '../options.ts';
import { heicFiles, heicToJpg, locationOption } from './heic.ts';
import { pictureCanvas, toBlob } from './pdf-core.ts';
import type { FileEngine } from './types.ts';

const picture = { accept: 'image/*', noun: 'picture', multiple: true };
const canvas = (w: number, h: number) => {
  if (w < 1 || h < 1 || w > 16384 || h > 16384 || w * h > 120e6)
    throw new UserError(
      `${Math.round(w)} × ${Math.round(h)} pixels is outside what a browser can handle. Choose a smaller size.`,
    );
  return Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
};
export function resize(src: HTMLCanvasElement, w: number, h: number) {
  let cur = src;
  // Halving in steps keeps small results sharp instead of jagged.
  while (cur.width / 2 > w && cur.height / 2 > h) {
    const c = canvas(cur.width / 2, cur.height / 2),
      g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(cur, 0, 0, c.width, c.height);
    cur = c;
  }
  const c = canvas(w, h),
    g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(cur, 0, 0, c.width, c.height);
  return c;
}
const flatten = (c: HTMLCanvasElement, color: string) => {
  const o = canvas(c.width, c.height),
    g = o.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, o.width, o.height);
  g.drawImage(c, 0, 0);
  return o;
};

export function bmp(c: HTMLCanvasElement): Blob {
  const { width: w, height: h } = c,
    px = c.getContext('2d')!.getImageData(0, 0, w, h).data,
    row = Math.ceil((w * 3) / 4) * 4;
  const b = new Uint8Array(54 + row * h),
    d = new DataView(b.buffer);
  b[0] = 66;
  b[1] = 77;
  d.setUint32(2, b.length, true);
  d.setUint32(10, 54, true);
  d.setUint32(14, 40, true);
  d.setInt32(18, w, true);
  d.setInt32(22, h, true);
  d.setUint16(26, 1, true);
  d.setUint16(28, 24, true);
  d.setUint32(34, row * h, true);
  d.setUint32(38, 2835, true);
  d.setUint32(42, 2835, true);
  for (let y = 0; y < h; y++)
    for (let x = 0, o = 54 + (h - 1 - y) * row, i = y * w * 4; x < w; x++, i += 4) {
      b[o++] = px[i + 2];
      b[o++] = px[i + 1];
      b[o++] = px[i];
    }
  return new Blob([b], { type: 'image/bmp' });
}
export async function ico(src: HTMLCanvasElement, sizes: number[]): Promise<Blob> {
  const parts: Uint8Array[] = [];
  for (const s of sizes) {
    const k = Math.min(s / src.width, s / src.height),
      r = resize(src, Math.max(1, src.width * k), Math.max(1, src.height * k)),
      c = canvas(s, s);
    c.getContext('2d')!.drawImage(r, Math.round((s - r.width) / 2), Math.round((s - r.height) / 2));
    parts.push(new Uint8Array(await (await toBlob(c, 'image/png')).arrayBuffer()));
  }
  const head = new DataView(new ArrayBuffer(6 + 16 * sizes.length));
  head.setUint16(2, 1, true);
  head.setUint16(4, sizes.length, true);
  let at = head.byteLength;
  sizes.forEach((s, i) => {
    const o = 6 + i * 16;
    head.setUint8(o, s % 256);
    head.setUint8(o + 1, s % 256);
    head.setUint16(o + 4, 1, true);
    head.setUint16(o + 6, 32, true);
    head.setUint32(o + 8, parts[i].length, true);
    head.setUint32(o + 12, at, true);
    at += parts[i].length;
  });
  return new Blob([head.buffer, ...(parts as BlobPart[])], { type: 'image/x-icon' });
}
async function gif(c: HTMLCanvasElement): Promise<Blob> {
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
  const { width: w, height: h } = c,
    d = c.getContext('2d')!.getImageData(0, 0, w, h).data;
  const clear = d.some((v: number, i: number) => i % 4 === 3 && v < 128);
  const pal = quantize(d, 256, { format: clear ? 'rgba4444' : 'rgb565', oneBitAlpha: clear }),
    idx = applyPalette(d, pal, clear ? 'rgba4444' : 'rgb565'),
    g = GIFEncoder();
  const hole = clear ? pal.findIndex((p: number[]) => p[3] === 0) : -1;
  g.writeFrame(idx, w, h, { palette: pal, transparent: hole >= 0, transparentIndex: Math.max(0, hole) });
  g.finish();
  return new Blob([g.bytes()], { type: 'image/gif' });
}
/** Pulls the largest icon out of an ICO file. */
async function readIco(file: File): Promise<Blob> {
  const buf = await file.arrayBuffer(),
    d = new DataView(buf);
  if (buf.byteLength < 22 || d.getUint16(0, true) !== 0 || d.getUint16(2, true) !== 1)
    throw new UserError(`“${file.name}” is not an ICO file.`);
  const n = d.getUint16(4, true);
  let best = 0,
    score = -1;
  for (let i = 0; i < n; i++) {
    const o = 6 + i * 16,
      s = (d.getUint8(o) || 256) * 1000 + d.getUint16(o + 6, true);
    if (s > score) {
      score = s;
      best = o;
    }
  }
  const len = d.getUint32(best + 8, true),
    at = d.getUint32(best + 12, true),
    body = buf.slice(at, at + len);
  if (new DataView(body).getUint32(0) === 0x89504e47) return new Blob([body], { type: 'image/png' });
  const head = new Uint8Array(22);
  head.set(new Uint8Array(buf, best, 16), 6);
  head[2] = 1;
  head[4] = 1;
  new DataView(head.buffer).setUint32(18, 22, true);
  const url = URL.createObjectURL(new Blob([head, body], { type: 'image/x-icon' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = canvas(img.naturalWidth, img.naturalHeight);
    c.getContext('2d')!.drawImage(img, 0, 0);
    return await toBlob(c, 'image/png');
  } catch {
    throw new UserError(`“${file.name}” could not be read.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}
const ext: Record<string, string> = { jpeg: 'jpg' };
export async function encode(c: HTMLCanvasElement, type: string, v: Values): Promise<Blob> {
  const q = Number(v.quality ?? 90) / 100;
  switch (type) {
    case 'jpeg':
    case 'jpg':
      return toBlob(flatten(c, String(v.bg ?? '#ffffff')), 'image/jpeg', q);
    case 'webp':
      return toBlob(c, 'image/webp', q);
    case 'bmp':
      return bmp(flatten(c, String(v.bg ?? '#ffffff')));
    case 'gif':
      return gif(c);
    case 'ico':
      return ico(c, [Math.min(256, Math.max(16, Math.max(c.width, c.height)))]);
    default:
      return toBlob(c, 'image/png');
  }
}
const quality: Option = {
  id: 'quality',
  label: 'Quality',
  type: 'range',
  default: 90,
  min: 10,
  max: 100,
  unit: '%',
  showIf: (v) => !v.type || ['jpeg', 'webp', 'same'].includes(String(v.type)),
};
const bg: Option = {
  id: 'bg',
  label: 'Fill see-through areas with',
  type: 'color',
  default: '#ffffff',
  showIf: (v) => !v.type || ['jpeg', 'bmp'].includes(String(v.type)),
};
const typeOf = (f: File) =>
  ({ 'image/jpeg': 'jpeg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/bmp': 'bmp' })[f.type] ?? 'png';

const change = (
  action: string,
  options: Option[],
  suffix: string,
  f: (c: HTMLCanvasElement, v: Values) => HTMLCanvasElement,
): FileEngine => ({
  ...picture,
  action,
  options,
  run: async (files, v, ctx) => {
    const out = [];
    for (const [i, file] of files.entries()) {
      const t = typeOf(file),
        c = f(await pictureCanvas(file), v);
      out.push({ name: `${baseName(file.name)}${suffix}.${ext[t] ?? t}`, blob: await encode(c, t, v) });
      ctx.progress((i + 1) / files.length);
    }
    return out;
  },
});
const convert = (to: string, accept: string, noun: string, options: Option[]): FileEngine => ({
  accept,
  noun,
  multiple: true,
  action: `Convert to ${to === 'webp' ? 'WebP' : to.toUpperCase()}`,
  options,
  run: async (files, v, ctx) => {
    const out = [];
    for (const [i, file] of files.entries()) {
      out.push({
        name: `${baseName(file.name)}.${to}`,
        blob: await encode(await pictureCanvas(file), to, v),
      });
      ctx.progress((i + 1) / files.length);
    }
    return out;
  },
});
export const imageEngines: Record<string, FileEngine> = {
  'heic-to-jpg': {
    accept: heicFiles,
    noun: 'HEIC photo',
    multiple: true,
    action: 'Convert to JPG',
    options: [quality, locationOption],
    run: async (files, v, ctx) => {
      const out: Output[] = [];
      await heicToJpg(
        files,
        { quality: Number(v.quality) / 100, removePlace: v.place !== false },
        ctx,
        (jpg, f) => {
          out.push({ name: `${baseName(f.name)}.jpg`, blob: new Blob([jpg], { type: 'image/jpeg' }) });
        },
      );
      return out;
    },
  },
  'image-converter': {
    ...picture,
    action: 'Convert pictures',
    options: [
      {
        id: 'type',
        label: 'Convert to',
        type: 'select',
        default: 'webp',
        choices: [
          ['jpeg', 'JPG'],
          ['png', 'PNG'],
          ['webp', 'WebP'],
          ['bmp', 'BMP'],
          ['gif', 'GIF'],
          ['ico', 'ICO'],
        ],
      },
      quality,
      bg,
    ],
    run: (files, v, ctx) => convert(ext[String(v.type)] ?? String(v.type), '', '', []).run(files, v, ctx),
  },
  'image-resizer': change(
    'Resize pictures',
    [
      {
        id: 'mode',
        label: 'Resize by',
        type: 'select',
        default: 'width',
        choices: [
          ['width', 'Width, keep shape'],
          ['height', 'Height, keep shape'],
          ['percent', 'Percent'],
          ['exact', 'Exact size'],
        ],
      },
      {
        id: 'w',
        label: 'Width',
        type: 'number',
        default: 1200,
        min: 1,
        step: 1,
        unit: 'px',
        showIf: (v) => v.mode === 'width' || v.mode === 'exact',
      },
      {
        id: 'h',
        label: 'Height',
        type: 'number',
        default: 800,
        min: 1,
        step: 1,
        unit: 'px',
        showIf: (v) => v.mode === 'height' || v.mode === 'exact',
      },
      {
        id: 'p',
        label: 'Percent',
        type: 'number',
        default: 50,
        min: 1,
        max: 400,
        step: 1,
        unit: '%',
        showIf: (v) => v.mode === 'percent',
      },
      quality,
    ],
    '-resized',
    (c, v) => {
      const w = Number(v.w),
        h = Number(v.h),
        k = v.mode === 'percent' ? Number(v.p) / 100 : v.mode === 'width' ? w / c.width : h / c.height;
      return v.mode === 'exact'
        ? resize(c, w, h)
        : resize(c, Math.max(1, c.width * k), Math.max(1, c.height * k));
    },
  ),
  'image-enlarger': change(
    'Enlarge pictures',
    [
      {
        id: 'k',
        label: 'Make it',
        type: 'select',
        default: '2',
        choices: [
          ['2', '2 times bigger'],
          ['3', '3 times bigger'],
          ['4', '4 times bigger'],
        ],
      },
    ],
    '-large',
    (c, v) => resize(c, c.width * Number(v.k), c.height * Number(v.k)),
  ),
  'rotate-image': change(
    'Rotate pictures',
    [
      {
        id: 'a',
        label: 'Turn by',
        type: 'select',
        default: '90',
        choices: [
          ['90', '90° right'],
          ['-90', '90° left'],
          ['180', '180°'],
          ['custom', 'Another angle'],
        ],
      },
      {
        id: 'deg',
        label: 'Angle',
        type: 'range',
        default: 15,
        min: -180,
        max: 180,
        unit: '°',
        showIf: (v) => v.a === 'custom',
      },
    ],
    '-rotated',
    (c, v) => {
      const a = ((v.a === 'custom' ? Number(v.deg) : Number(v.a)) * Math.PI) / 180,
        s = Math.abs(Math.sin(a)),
        k = Math.abs(Math.cos(a)),
        o = canvas(Math.round(c.width * k + c.height * s), Math.round(c.width * s + c.height * k)),
        g = o.getContext('2d')!;
      g.translate(o.width / 2, o.height / 2);
      g.rotate(a);
      g.drawImage(c, -c.width / 2, -c.height / 2);
      return o;
    },
  ),
  'flip-image': change(
    'Flip pictures',
    [
      {
        id: 'd',
        label: 'Flip',
        type: 'select',
        default: 'h',
        choices: [
          ['h', 'Left to right'],
          ['v', 'Top to bottom'],
          ['b', 'Both ways'],
        ],
      },
    ],
    '-flipped',
    (c, v) => {
      const o = canvas(c.width, c.height),
        g = o.getContext('2d')!,
        x = v.d !== 'v',
        y = v.d !== 'h';
      g.translate(x ? c.width : 0, y ? c.height : 0);
      g.scale(x ? -1 : 1, y ? -1 : 1);
      g.drawImage(c, 0, 0);
      return o;
    },
  ),
  'image-compressor': {
    ...picture,
    action: 'Compress pictures',
    options: [
      {
        id: 'type',
        label: 'Save as',
        type: 'select',
        default: 'same',
        choices: [
          ['same', 'JPG or WebP, as it was'],
          ['webp', 'WebP, usually smallest'],
          ['jpeg', 'JPG'],
        ],
      },
      { ...quality, default: 72 } as Option,
      {
        id: 'max',
        label: 'Longest side at most',
        type: 'select',
        default: '0',
        choices: [
          ['0', 'Keep the size'],
          ['2560', '2560 px'],
          ['1920', '1920 px'],
          ['1280', '1280 px'],
        ],
      },
    ],
    run: async (files, v, ctx) => {
      const out = [];
      for (const [i, f] of files.entries()) {
        let c = await pictureCanvas(f);
        const m = Number(v.max);
        if (m && Math.max(c.width, c.height) > m) {
          const k = m / Math.max(c.width, c.height);
          c = resize(c, c.width * k, c.height * k);
        }
        const t = v.type === 'same' ? (f.type === 'image/jpeg' ? 'jpeg' : 'webp') : String(v.type),
          b = await encode(c, t, v),
          small = b.size < f.size;
        ctx.note(
          small
            ? `${f.name}: ${formatBytes(f.size)} down to ${formatBytes(b.size)}.`
            : `${f.name} was already small, so it is unchanged.`,
        );
        out.push(
          small ? { name: `${baseName(f.name)}-small.${ext[t] ?? t}`, blob: b } : { name: f.name, blob: f },
        );
        ctx.progress((i + 1) / files.length);
      }
      return out;
    },
  },
  'ico-converter': {
    ...picture,
    action: 'Make ICO',
    run: async (files) =>
      Promise.all(
        files.map(async (f) => ({
          name: `${baseName(f.name)}.ico`,
          blob: await ico(await pictureCanvas(f), [16, 32, 48, 256]),
        })),
      ),
  },
  'ico-to-png': {
    accept: '.ico,image/x-icon,image/vnd.microsoft.icon',
    noun: 'ICO file',
    multiple: true,
    action: 'Convert to PNG',
    run: (files) =>
      Promise.all(files.map(async (f) => ({ name: `${baseName(f.name)}.png`, blob: await readIco(f) }))),
  },
};
const mime: Record<string, string> = {
  jpg: '.jpg,.jpeg,image/jpeg',
  png: '.png,image/png',
  webp: '.webp,image/webp',
};
for (const [a, b] of [
  ['jpg', 'png'],
  ['png', 'jpg'],
  ['webp', 'jpg'],
  ['webp', 'png'],
  ['jpg', 'webp'],
  ['png', 'webp'],
  ['jpg', 'bmp'],
  ['png', 'bmp'],
  ['jpg', 'gif'],
  ['png', 'gif'],
  ['jpg', 'ico'],
  ['png', 'ico'],
])
  imageEngines[`${a}-to-${b}`] = convert(b, mime[a], `${a === 'webp' ? 'WebP' : a.toUpperCase()} picture`, [
    ...(b === 'jpg' || b === 'webp' ? [quality] : []),
    ...((b === 'jpg' || b === 'bmp') && a !== 'jpg' ? [bg] : []),
  ]);
