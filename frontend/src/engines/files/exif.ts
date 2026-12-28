/** Bytes taken by one value of each EXIF type. */
const sizes: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
const main = [0x010f, 0x0110, 0x0132]; // maker, model, date
const shot = [
  0x829a, 0x829d, 0x8827, 0x9003, 0x9004, 0x9201, 0x9202, 0x9204, 0x9209, 0x920a, 0xa405, 0xa433, 0xa434,
];
/** The time zone hints at where a photo was taken, so it goes when the location goes. */
const zones = [0x9010, 0x9011, 0x9012];
const EXIF = 0x8769,
  GPS = 0x8825;
interface Entry {
  tag: number;
  type: number;
  count: number;
  data: Uint8Array;
}

/**
 * Picks the useful details out of a photo's EXIF block and writes them as a new one.
 * Only the fields listed above are copied. Everything else a camera adds, such as serial numbers,
 * owner names and the maker's own notes, is left behind, because those can hold private data too.
 */
export function photoDetails(
  block: Uint8Array,
  keepLocation: boolean,
): { segment: Uint8Array | null; hadLocation: boolean } {
  const none = { segment: null, hadLocation: false };
  const v0 = new DataView(block.buffer, block.byteOffset, block.byteLength);
  if (block.length < 12) return none;
  // HEIC puts four bytes in front that say where the real start is.
  const start = 4 + v0.getUint32(0);
  if (start + 8 > block.length) return none;
  const tiff = block.subarray(start),
    v = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength),
    little = tiff[0] === 0x49;
  if (v.getUint16(2, little) !== 42) return none;

  const read = (at: number): Entry[] => {
    if (!at || at + 2 > tiff.length) return [];
    const out: Entry[] = [];
    for (let i = 0, n = v.getUint16(at, little); i < n && at + 14 + i * 12 <= tiff.length; i++) {
      const p = at + 2 + i * 12,
        type = v.getUint16(p + 2, little),
        count = v.getUint32(p + 4, little),
        size = (sizes[type] ?? 0) * count,
        from = size > 4 ? v.getUint32(p + 8, little) : p + 8;
      if (size && from + size <= tiff.length)
        out.push({ tag: v.getUint16(p, little), type, count, data: tiff.slice(from, from + size) });
    }
    return out;
  };
  const first = read(v.getUint32(4, little));
  const inside = (tag: number) => {
    const e = first.find((x) => x.tag === tag);
    return e?.type === 4 ? read(new DataView(e.data.buffer).getUint32(0, little)) : [];
  };
  const gps = inside(GPS),
    // Tags 1 to 4 are the position itself. Some cameras write an empty block with only a version.
    hadLocation = gps.some((e) => e.tag >= 1 && e.tag <= 4);
  const kept = keepLocation ? [...shot, ...zones] : shot;
  const a = first.filter((e) => main.includes(e.tag)),
    b = inside(EXIF).filter((e) => kept.includes(e.tag)),
    c = keepLocation ? gps : [];
  if (!a.length && !b.length && !c.length) return { segment: null, hadLocation };

  const room = (list: Entry[]) =>
    2 +
    list.length * 12 +
    4 +
    list.reduce((n, e) => n + (e.data.length > 4 ? (e.data.length + 1) & ~1 : 0), 0);
  const pointer = (tag: number): Entry => ({ tag, type: 4, count: 1, data: new Uint8Array(4) });
  const p1 = pointer(EXIF),
    p2 = pointer(GPS);
  const top = [...a, ...(b.length ? [p1] : []), ...(c.length ? [p2] : [])];
  const atB = 8 + room(top),
    atC = atB + (b.length ? room(b) : 0);
  new DataView(p1.data.buffer).setUint32(0, atB, little);
  new DataView(p2.data.buffer).setUint32(0, atC, little);

  const total = atC + (c.length ? room(c) : 0);
  if (total > 60_000) return { segment: null, hadLocation };
  const out = new Uint8Array(10 + total),
    w = new DataView(out.buffer);
  w.setUint16(0, 0xffe1);
  w.setUint16(2, 8 + total);
  out.set([0x45, 0x78, 0x69, 0x66, 0, 0], 4); // "Exif"
  const base = 10;
  out.set(little ? [0x49, 0x49] : [0x4d, 0x4d], base);
  w.setUint16(base + 2, 42, little);
  w.setUint32(base + 4, 8, little);
  const write = (list: Entry[], at: number) => {
    list.sort((x, y) => x.tag - y.tag);
    w.setUint16(base + at, list.length, little);
    let extra = at + 2 + list.length * 12 + 4;
    list.forEach((e, i) => {
      const p = base + at + 2 + i * 12;
      w.setUint16(p, e.tag, little);
      w.setUint16(p + 2, e.type, little);
      w.setUint32(p + 4, e.count, little);
      if (e.data.length > 4) {
        w.setUint32(p + 8, extra, little);
        out.set(e.data, base + extra);
        extra += (e.data.length + 1) & ~1;
      } else out.set(e.data, p + 8);
    });
  };
  write(top, 8);
  if (b.length) write(b, atB);
  if (c.length) write(c, atC);
  return { segment: out, hadLocation };
}
/** Puts a details block at the front of a JPG, where the standard wants it. */
export const withDetails = (jpg: Uint8Array, segment: Uint8Array | null): Uint8Array => {
  if (!segment) return jpg;
  const out = new Uint8Array(jpg.length + segment.length);
  out.set(jpg.subarray(0, 2));
  out.set(segment, 2);
  out.set(jpg.subarray(2), 2 + segment.length);
  return out;
};
