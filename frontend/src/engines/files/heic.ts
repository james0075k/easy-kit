import { UserError, type Option } from '../options.ts';
import { photoDetails, withDetails } from './exif.ts';
import { pictureCanvas, toBlob } from './pdf-core.ts';
import type { Ctx } from './types.ts';

/** The types come first because iPhones turn the photo into a JPG before handing it over if they are missing. */
export const heicFiles = 'image/heic,image/heif,.heic,.heif';
export const locationOption: Option = {
  id: 'place',
  label: 'Remove location data',
  type: 'checkbox',
  default: true,
};
interface Decoded {
  width: number;
  height: number;
  pixels: Uint8ClampedArray<ArrayBuffer>;
  profile: Uint8Array | null;
  wide: boolean;
  exif: Uint8Array | null;
  error?: 'unreadable' | 'large' | 'failed';
}

/** True when a colour profile's red is that of Display P3, which iPhones use. */
export function isP3(icc: Uint8Array): boolean {
  if (icc.length < 132) return false;
  const v = new DataView(icc.buffer, icc.byteOffset, icc.byteLength);
  for (let i = 0, n = v.getUint32(128); i < n && 144 + i * 12 <= icc.length; i++) {
    if (v.getUint32(132 + i * 12) !== 0x7258595a) continue; // "rXYZ"
    const at = v.getUint32(136 + i * 12);
    return at + 12 <= icc.length && Math.abs(v.getInt32(at + 8) / 65536 - 0.515) < 0.01;
  }
  return false;
}

function decode(file: File, data: ArrayBuffer, signal?: AbortSignal): Promise<Decoded> {
  return new Promise<Decoded>((ok, no) => {
    // A fresh worker each time gives the memory back, and keeps one bad file away from the next.
    const w = new Worker('/heic-worker.js');
    const end = () => {
      w.terminate();
      signal?.removeEventListener('abort', stop);
    };
    const stop = () => {
      end();
      no(signal!.reason);
    };
    const fail = (message: string) => {
      end();
      no(new UserError(message));
    };
    if (signal?.aborted) return stop();
    signal?.addEventListener('abort', stop);
    w.onerror = () => fail('The HEIC decoder could not start. Check your connection and try again.');
    w.onmessage = ({ data: r }: MessageEvent<Decoded>) => {
      if (r.error === 'unreadable') fail(`“${file.name}” is damaged, or is not a HEIC photo.`);
      else if (r.error === 'large')
        fail(`“${file.name}” has more than 100 million pixels, which is too many.`);
      else if (r.error)
        fail(
          `“${file.name}” could not be opened. Your device may be short of memory. Try one photo at a time.`,
        );
      else {
        end();
        ok(r);
      }
    };
    w.postMessage(data, [data]);
  });
}

/** Turns HEIC photos into JPG bytes, upright, one at a time. */
export async function heicToJpg(
  files: File[],
  { quality, removePlace }: { quality: number; removePlace: boolean },
  ctx: Ctx,
  each: (jpg: Uint8Array<ArrayBuffer>, file: File, i: number) => void | Promise<void>,
) {
  let places = 0;
  for (const [i, file] of files.entries()) {
    const data = await file.arrayBuffer(),
      head = new Uint8Array(data.slice(0, 12));
    let c: HTMLCanvasElement,
      details: Uint8Array | null = null;
    if (head[0] === 0xff && head[1] === 0xd8) {
      // Chat apps often leave the old name on a photo they have already turned into a JPG.
      c = await pictureCanvas(file);
      ctx.note(`“${file.name}” was already a JPG inside, so its date and camera were not copied.`);
    } else {
      if (String.fromCharCode(...head.subarray(4, 8)) !== 'ftyp')
        throw new UserError(`“${file.name}” is damaged, or is not a HEIC photo.`);
      const r = await decode(file, data, ctx.signal);
      const p3 = r.profile ? isP3(r.profile) : r.wide;
      c = Object.assign(document.createElement('canvas'), { width: r.width, height: r.height });
      // The canvas is sRGB, so the browser changes the colours to ones that look right everywhere.
      c.getContext('2d')!.putImageData(
        new ImageData(r.pixels, r.width, r.height, { colorSpace: p3 ? 'display-p3' : 'srgb' }),
        0,
        0,
      );
      if (r.exif) {
        const d = photoDetails(r.exif, !removePlace);
        details = d.segment;
        if (d.hadLocation) places++;
      }
    }
    const jpg = new Uint8Array(await (await toBlob(c, 'image/jpeg', quality)).arrayBuffer());
    c.width = c.height = 0;
    await each(withDetails(jpg, details) as Uint8Array<ArrayBuffer>, file, i);
    ctx.progress((i + 1) / files.length);
  }
  if (places)
    ctx.note(
      `${places === 1 ? 'One photo' : `${places} photos`} said where ${places === 1 ? 'it was' : 'they were'} taken. ${removePlace ? 'That was removed.' : 'The new file still says so.'}`,
    );
}
