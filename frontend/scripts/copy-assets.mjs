// pdf.js needs its worker, fonts and decoders served as plain files.
import { cpSync, mkdirSync } from 'node:fs';
const from = new URL('../node_modules/pdfjs-dist/', import.meta.url);
const to = new URL('../public/pdfjs/', import.meta.url);
mkdirSync(to, { recursive: true });
cpSync(new URL('build/pdf.worker.min.mjs', from), new URL('pdf.worker.min.mjs', to));
for (const d of ['cmaps', 'standard_fonts', 'wasm', 'iccs'])
  cpSync(new URL(`${d}/`, from), new URL(`${d}/`, to), { recursive: true });
await import('./build-sprite.mjs');
