// Collects every icon the site uses into one small, cacheable file: public/icons.svg
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { categories, tools } from '../src/tools/registry.ts';
import { picture } from './tool-icons.mjs';

const ui = [
  'search',
  'sun',
  'moon',
  'menu',
  'x',
  'chevron-right',
  'chevron-down',
  'upload',
  'download',
  'copy',
  'check',
  'trash-2',
  'rotate-cw',
  'rotate-ccw',
  'plus',
  'arrow-up',
  'arrow-down',
  'arrow-left-right',
  'arrow-right',
  'arrow-left',
  'laptop',
  'cloud',
  'info',
  'type',
  'image',
  'square',
  'circle',
  'highlighter',
  'pencil',
  'minus',
  'signature',
  'mouse-pointer-2',
  'undo-2',
  'square-check',
  'text-cursor-input',
  'camera',
  'file',
  'loader-circle',
  'eraser',
  'crop',
  'grip-vertical',
  'refresh-cw',
  'mail',
];
// "HTML>indent-increase" puts a line icon beside a format name. "JPG>PNG" needs no icon at all.
const pairs = tools.filter((t) => t.icon.includes('>')).map((t) => t.icon.split('>')[1]);
const names = new Set([...ui, ...categories.map((c) => c.icon), ...pairs.filter((p) => /^[a-z]/.test(p))]);
const pictures = new Set(tools.map((t) => t.icon).filter((i) => !i.includes('>')));
const dir = new URL('../node_modules/lucide-static/icons/', import.meta.url);
const missing = [...names, ...pictures].filter((n) => !existsSync(new URL(`${n}.svg`, dir)));
if (missing.length) {
  console.error('Unknown icon names:', missing.join(', '));
  process.exit(1);
}
const lines = (n) =>
  readFileSync(new URL(`${n}.svg`, dir), 'utf8')
    .replace(/<!--.*?-->/gs, '')
    .replace(/^[\s\S]*?<svg[\s\S]*?>|<\/svg>\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const symbols = [
  ...[...names]
    .sort()
    .map(
      (n) =>
        `<symbol id="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${lines(n)}</symbol>`,
    ),
  ...[...pictures]
    .sort()
    .map(
      (n) =>
        `<symbol id="t-${n}" viewBox="0 0 32 32" stroke-linecap="round" stroke-linejoin="round">${picture(n, lines(n))}</symbol>`,
    ),
];
const file = `<svg xmlns="http://www.w3.org/2000/svg">${symbols.join('')}</svg>\n`,
  size = gzipSync(file).length;
if (size > 60_000) {
  console.error(`icons.svg is ${size} bytes compressed. The limit is 60,000.`);
  process.exit(1);
}
writeFileSync(new URL('../public/icons.svg', import.meta.url), file);
console.log(`icons.svg: ${symbols.length} icons, ${(size / 1000).toFixed(1)} kB compressed`);
