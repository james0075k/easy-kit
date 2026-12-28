// The tool pictures. Two plates act out the job: a solid one, and a glass one in front.
// Drawn on a 32 by 32 grid. The colours are custom properties set on .ti in globals.css.
const plate =
  (kind) =>
  (x, y, w, h, r = 4, extra = '') =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${kind} ${extra}/>`;
const SOLID = 'style="fill:var(--c)"',
  GLASS = 'style="fill:var(--ig);stroke:var(--ie);stroke-width:1.5"';
const solid = plate(SOLID),
  glass = plate(GLASS);
const line =
  (colour) =>
  (d, width = 2.2, extra = '') =>
    `<path d="${d}" style="fill:none;stroke:${colour};stroke-width:${width}" ${extra}/>`;
/** White on a solid plate, dark on glass, and a tone that shows on the page itself. */
const white = line('#fff'),
  dark = line('var(--ik)'),
  bare = line('var(--ib)'),
  /** Half over a solid plate and half over the page, so it needs to show on both. */
  loop = line('var(--ih)');

/** Pictures drawn for one job. The names match `icon` in the registry. */
export const drawn = {
  combine:
    solid(1, 5, 18, 22) +
    glass(13, 5, 18, 22) +
    white('M4 16h6M7.5 13l3 3-3 3') +
    dark('M28 16h-6M24.5 13l-3 3 3 3'),
  scissors:
    solid(1, 5, 12, 22, 3.5) +
    glass(19, 5, 12, 22, 3.5) +
    bare('M16 2v28', 2.2, 'stroke-dasharray="3.2 4"') +
    white('M10 16H4.5M7 13l-3 3 3 3') +
    dark('M22 16h5.5M25 13l3 3-3 3'),
  'file-output': solid(2, 13, 22, 17) + glass(12, 2, 17, 20) + dark('M20.5 17V7.5M16.5 11l4-4 4 4'),
  'file-minus':
    solid(3, 2, 19, 25) + glass(14, 15, 16, 15) + dark('M18 22.5h8') + white('M7.5 8h10M7.5 12.5h6'),
  'layout-grid':
    solid(2, 2, 12, 12, 3) +
    solid(17, 2, 12, 12, 3) +
    solid(2, 17, 12, 12, 3) +
    glass(14.5, 14.5, 15, 15, 3.5, 'transform="rotate(-10 22 22)"'),
  shrink:
    glass(2, 2, 28, 28, 6) +
    solid(11, 11, 10, 10, 2.5) +
    dark('M26 6l-4 4M22 6.5V10h3.5M6 26l4-4M10 25.5V22H6.5'),
  expand:
    glass(2, 2, 28, 28, 6) +
    solid(9, 9, 14, 14, 3) +
    dark('M22 6h4v4M10 26H6v-4') +
    white('M13.5 18.5l5-5', 2),
  scaling: glass(2, 2, 28, 28, 6) + solid(2, 16, 14, 14, 4) + dark('M17.5 14.5L25 7M19.5 6.5H25.5V12.5'),
  'rotate-cw':
    solid(4, 10, 15, 19, 3.5, 'transform="rotate(-20 11 20)"') +
    glass(13, 11, 15, 19, 3.5) +
    bare('M9 6.5C13.5 2.5 20 2.5 24 6.5M24.5 2v5h-5'),
  'flip-horizontal-2':
    `<path d="M13 6v20H3.5a1.5 1.5 0 0 1-1.3-2.2L11 6z" ${SOLID}/>` +
    `<path d="M19 6v20h9.5a1.5 1.5 0 0 0 1.3-2.2L21 6z" ${GLASS}/>` +
    bare('M16 2v28', 2.2, 'stroke-dasharray="3.2 4"'),
  crop: solid(8, 8, 16, 16, 2) + bare('M8 2v20a2 2 0 0 0 2 2h20M2 8h20a2 2 0 0 1 2 2v20', 2.6),
  lock:
    solid(3, 2, 19, 26) +
    loop('M17.5 17v-3a4 4 0 0 1 8 0v3', 2.4) +
    glass(13, 17, 17, 13) +
    dark('M21.5 22v3'),
  'lock-open':
    solid(3, 2, 19, 26) +
    loop('M25.5 17v-5.5a3.5 3.5 0 0 1 6 -1.5', 2.4) +
    glass(13, 17, 17, 13) +
    dark('M21.5 22v3'),
  'git-compare':
    solid(1, 4, 14, 24, 3.5) +
    glass(17, 4, 14, 24, 3.5) +
    white('M5 10h6M5 16h6M5 22h6') +
    dark('M21 10h6M24 13.5v5M21.5 16h5M21 22h6'),
  eraser: solid(2, 2, 19, 25) + glass(9, 6, 20, 24) + dark('M13 11.5h12M13 25h7') + dark('M14 18.3h10', 5.5),
  'scan-line': solid(5, 2, 22, 28) + white('M10 7h12M10 25h8') + glass(1, 12, 30, 8, 3) + dark('M6 16h20'),
  'scan-text':
    solid(7, 7, 18, 18, 4) +
    white('M12 12.5h8M16 12.5v7.5', 2.4) +
    bare('M2 8V5a3 3 0 0 1 3-3h3M24 2h3a3 3 0 0 1 3 3v3M30 24v3a3 3 0 0 1-3 3h-3M8 30H5a3 3 0 0 1-3-3v-3'),
  'text-cursor-input':
    solid(3, 2, 20, 28) +
    white('M8 7h10') +
    glass(7, 13, 24, 11, 3.5) +
    dark('M12 16h4M14 16v5M12 21h4', 1.8),
  images:
    solid(2, 2, 21, 21) +
    glass(9, 9, 21, 21) +
    dark('M12.5 26l5-6 3.5 4 2.5-2.5 3.5 4') +
    `<circle cx="23.5" cy="15" r="2" style="fill:var(--ik)"/>`,
};
/** Jobs done to a page: the page, with the action on a glass plate over its corner. */
const onPage = ['wrench', 'list-ordered', 'stamp', 'pen-line', 'signature', 'sparkles', 'languages'];

/** Puts a line icon (24 by 24) on a plate, with its lines as heavy as the drawn pictures. */
const glyph = (inner, x, y, size, weight) =>
  `<g transform="translate(${x} ${y}) scale(${+(size / 24).toFixed(3)})" style="fill:none;stroke:var(--ik);stroke-width:${+((weight * 24) / size).toFixed(2)}">${inner}</g>`;
export function picture(name, inner) {
  if (drawn[name]) return drawn[name];
  if (onPage.includes(name))
    return (
      solid(2, 1, 20, 27) +
      white('M6.5 6.5h11M6.5 11h4') +
      glass(10.5, 10.5, 20.5, 20.5) +
      glyph(inner, 13.25, 13.25, 15, 1.9)
    );
  return (
    solid(1, 1, 21, 21, 5, 'transform="rotate(-8 11 11)"') +
    glass(6, 6, 25, 25, 5.5) +
    glyph(inner, 9.25, 9.25, 18.5, 1.9)
  );
}
