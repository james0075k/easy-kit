import { lib, save, toBlob } from './pdf-core.ts';

export interface Shot {
  url: string;
  blob: Blob;
  w: number;
  h: number;
}
/** One scanned page from a camera picture. `grey` turns paper white and ink dark, whatever the lighting. */
export async function toShot(src: CanvasImageSource, w: number, h: number, grey: boolean): Promise<Shot> {
  const k = Math.min(1, 2400 / Math.max(w, h)),
    c = Object.assign(document.createElement('canvas'), {
      width: Math.round(w * k),
      height: Math.round(h * k),
    }),
    g = c.getContext('2d')!;
  g.drawImage(src, 0, 0, c.width, c.height);
  if (grey) {
    const d = g.getImageData(0, 0, c.width, c.height),
      p = d.data,
      hist = new Uint32Array(256);
    for (let i = 0; i < p.length; i += 4) {
      const y = (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8;
      p[i] = y;
      hist[y]++;
    }
    const n = c.width * c.height;
    let lo = 0,
      hi = 255,
      s = 0;
    while (lo < 255 && (s += hist[lo]) < n * 0.02) lo++;
    s = 0;
    while (hi > 0 && (s += hist[hi]) < n * 0.35) hi--;
    const r = Math.max(40, hi - lo);
    for (let i = 0; i < p.length; i += 4) {
      const y = Math.min(255, Math.max(0, ((p[i] - lo) / r) * 255));
      p[i] = p[i + 1] = p[i + 2] = y;
    }
    g.putImageData(d, 0, 0);
  }
  const blob = await toBlob(c, 'image/jpeg', 0.85);
  return { blob, url: URL.createObjectURL(blob), w: c.width, h: c.height };
}
export async function readShot(f: Blob, grey: boolean): Promise<Shot> {
  const b = await createImageBitmap(f);
  try {
    return await toShot(b, b.width, b.height, grey);
  } finally {
    b.close();
  }
}
export async function shotsToPdf(shots: Shot[]): Promise<Blob> {
  const { PDFDocument } = await lib(),
    doc = await PDFDocument.create();
  for (const s of shots) {
    const img = await doc.embedJpg(await s.blob.arrayBuffer()),
      k = 842 / Math.max(s.w, s.h),
      W = s.w * k,
      H = s.h * k;
    doc.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H });
  }
  return save(doc);
}
