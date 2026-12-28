import { preload } from 'react-dom';

const latin = new URL(
  '../../node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2',
  import.meta.url,
).href;
/** Asks for the main font at once, so most visits never see the stand-in. */
export function MainFont() {
  preload(latin, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  return null;
}
