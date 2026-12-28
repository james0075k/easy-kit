// Opens one HEIC photo with libheif, away from the page. The page ends this worker after each photo.
// The decoder is kept as its own unchanged files in /heif, copied there by scripts/copy-assets.mjs.
importScripts('/heif/libheif.js');

// More pixels than this would run a browser tab out of memory.
const MOST_PIXELS = 100e6;
const RGB = 1,
  RGBA = 11,
  INTERLEAVED = 10;

function open(h, file) {
  const word = (p) => h.HEAPU32[p >> 2];
  const spare = h._malloc(64),
    out = spare + 32;
  const check = () => {
    if (word(spare) !== 0) throw new Error('unreadable');
  };
  const mem = h._malloc(file.length);
  h.HEAPU8.set(file, mem);
  const ctx = h._heif_context_alloc();
  h._heif_context_read_from_memory(spare, ctx, mem, file.length, 0);
  check();
  h._heif_context_get_primary_image_handle(spare, ctx, out);
  check();
  const photo = word(out);
  if (h._heif_image_handle_get_width(photo) * h._heif_image_handle_get_height(photo) > MOST_PIXELS)
    throw new Error('large');

  // Read these first: decoding can move the memory, and they are small.
  let profile = null;
  const profileSize = h._heif_image_handle_get_raw_color_profile_size(photo);
  if (profileSize) {
    const p = h._malloc(profileSize);
    h._heif_image_handle_get_raw_color_profile(spare, photo, p);
    if (word(spare) === 0) profile = h.HEAPU8.slice(p, p + profileSize);
  }
  let wide = false;
  h._heif_image_handle_get_nclx_color_profile(spare, photo, out);
  if (word(spare) === 0 && word(out)) wide = word(word(out) + 4) === 12;

  let exif = null;
  const count = h._heif_image_handle_get_number_of_metadata_blocks(photo, 0);
  const ids = h._malloc(4 * (count + 1));
  h._heif_image_handle_get_list_of_metadata_block_IDs(photo, 0, ids, count);
  for (let i = 0; i < count && !exif; i++) {
    const id = word(ids + i * 4),
      name = h._heif_image_handle_get_metadata_type(photo, id);
    if (String.fromCharCode(...h.HEAPU8.subarray(name, name + 4)) !== 'Exif') continue;
    const size = h._heif_image_handle_get_metadata_size(photo, id),
      p = h._malloc(size);
    h._heif_image_handle_get_metadata(spare, photo, id, p);
    if (word(spare) === 0) exif = h.HEAPU8.slice(p, p + size);
  }

  // The decoder turns the photo upright here, using the rotation stored in the file.
  h._heif_decode_image(spare, photo, out, RGB, RGBA, 0);
  check();
  const picture = word(out),
    width = h._heif_image_get_width(picture, INTERLEAVED),
    height = h._heif_image_get_height(picture, INTERLEAVED),
    from = h._heif_image_get_plane_readonly(picture, INTERLEAVED, out),
    stride = word(out),
    pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    pixels.set(h.HEAPU8.subarray(from + y * stride, from + y * stride + width * 4), y * width * 4);
  return { width, height, pixels, profile, wide, exif };
}

onmessage = ({ data }) => {
  const h = libheif({
    locateFile: (f) => `/heif/${f}`,
    onAbort: () => postMessage({ error: 'failed' }),
    onRuntimeInitialized: () =>
      // One step later, so that the library has finished setting itself up.
      setTimeout(() => {
        try {
          const r = open(h, new Uint8Array(data));
          postMessage(r, [r.pixels.buffer]);
        } catch (e) {
          postMessage({ error: ['unreadable', 'large'].includes(e.message) ? e.message : 'failed' });
        }
      }),
  });
};
