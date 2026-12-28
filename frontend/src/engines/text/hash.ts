/** MD5 is not in Web Crypto, so it is written out here. Checksums and old WordPress hashes only. */
export function md5(input: Uint8Array): Uint8Array {
  const s = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const k = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
  const len = (((input.length + 8) >> 6) + 1) * 64;
  const buf = new Uint8Array(len);
  buf.set(input);
  buf[input.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(len - 8, (input.length * 8) >>> 0, true);
  view.setUint32(len - 4, Math.floor(input.length / 2 ** 29), true);
  let [a0, b0, c0, d0] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let o = 0; o < len; o += 64) {
    let [a, b, c, d] = [a0, b0, c0, d0];
    for (let i = 0; i < 64; i++) {
      const r = i >> 4;
      const f =
        r === 0 ? (b & c) | (~b & d) : r === 1 ? (d & b) | (~d & c) : r === 2 ? b ^ c ^ d : c ^ (b | ~d);
      const g = r === 0 ? i : r === 1 ? (5 * i + 1) % 16 : r === 2 ? (3 * i + 5) % 16 : (7 * i) % 16;
      const x = (a + f + k[i] + view.getUint32(o + g * 4, true)) >>> 0;
      const n = s[r * 4 + (i % 4)];
      [a, d, c, b] = [d, c, b, (b + ((x << n) | (x >>> (32 - n)))) >>> 0];
    }
    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }
  const out = new Uint8Array(16),
    dv = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((v, i) => dv.setUint32(i * 4, v, true));
  return out;
}
export const hex = (b: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** The phpass "portable" hash. WordPress accepts it and upgrades it at the next login. */
export function phpass(password: string, salt?: string, cost = 13): string {
  const itoa = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const enc = new TextEncoder();
  const chars = salt ?? [...crypto.getRandomValues(new Uint8Array(8))].map((b) => itoa[b & 63]).join('');
  const pw = enc.encode(password);
  const join = (a: Uint8Array, b: Uint8Array) => {
    const r = new Uint8Array(a.length + b.length);
    r.set(a);
    r.set(b, a.length);
    return r;
  };
  let h = md5(join(enc.encode(chars), pw));
  for (let i = 0; i < 2 ** cost; i++) h = md5(join(h, pw));
  let out = '',
    i = 0;
  while (i < 16) {
    let v = h[i++];
    out += itoa[v & 63];
    if (i < 16) v |= h[i] << 8;
    out += itoa[(v >> 6) & 63];
    if (i++ >= 16) break;
    if (i < 16) v |= h[i] << 16;
    out += itoa[(v >> 12) & 63];
    if (i++ >= 16) break;
    out += itoa[(v >> 18) & 63];
  }
  return `$P$${itoa[cost]}${chars}${out}`;
}
