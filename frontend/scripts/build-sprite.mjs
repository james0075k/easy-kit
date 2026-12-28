// Collects every icon the site uses into one small, cacheable file: public/icons.svg
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { categories, tools } from '../src/tools/registry.ts';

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
const names = new Set([
  ...ui,
  ...categories.map((c) => c.icon),
  ...tools.map((t) => t.icon).filter((i) => !i.includes('>')),
]);
const dir = new URL('../node_modules/lucide-static/icons/', import.meta.url);
const missing = [...names].filter((n) => !existsSync(new URL(`${n}.svg`, dir)));
if (missing.length) {
  console.error('Unknown icon names:', missing.join(', '));
  process.exit(1);
}
const symbols = [...names].sort().map((n) => {
  const inner = readFileSync(new URL(`${n}.svg`, dir), 'utf8')
    .replace(/<!--.*?-->/gs, '')
    .replace(/^[\s\S]*?<svg[\s\S]*?>|<\/svg>\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return `<symbol id="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</symbol>`;
});
writeFileSync(
  new URL('../public/icons.svg', import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg">${symbols.join('')}</svg>\n`,
);
console.log(`icons.svg: ${names.size} icons`);
