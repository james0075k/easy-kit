import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import type { ReactNode } from 'react';
import { typeClass } from '@/components/Icon';
import { site } from '@/site.config';

/* The picture shown when a link is shared. Chat apps show it about 300px wide, and some cut it to a square,
   so it holds only a large icon, a large name and one short line, all in the middle. */
export const ogSize = { width: 1200, height: 630 };

// These run while the site is built. Each path is written out so that the build knows which files it needs.
// A bold, wide copy of the site's font. The image maker can't read variable or woff2 fonts.
const font = readFile(join(process.cwd(), 'src/assets/share-bold.woff'));
const css = readFile(join(process.cwd(), 'src/app/globals.css'), 'utf8');
const sprite = readFile(join(process.cwd(), 'public/icons.svg'), 'utf8');

const ink = '#0b211b';
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** `share` of the first colour, and the rest of the second. */
const mix = (a: string, share: number, b: string) =>
  `#${rgb(a)
    .map((v, i) =>
      Math.round(v * share + rgb(b)[i] * (1 - share))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
/** Colours stay in globals.css. This reads the one that belongs to a class. */
async function tint(name: string) {
  const c = new RegExp(`\\.${name} \\{\\s*--c: (#[0-9a-f]{6})`).exec(await css)?.[1];
  if (!c) throw new Error(`No colour for .${name} in globals.css`);
  return c;
}
const picture = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
async function symbol(id: string, c: string, onPlates = false) {
  const [, attrs, inner] = new RegExp(`<symbol id="${id}"([^>]*)>(.*?)</symbol>`).exec(await sprite)!;
  const own: Record<string, string> = {
    c,
    ig: mix(c, 0.12, '#ffffff'),
    ie: mix(c, 0.76, '#000000'),
    ik: mix(c, 0.58, '#000000'),
    ib: mix(c, 0.72, ink),
    ih: mix(c, 0.58, '#000000'),
  };
  if (onPlates)
    return picture(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="1" y="1" width="21" height="21" rx="5" fill="${c}" transform="rotate(-8 11 11)"/><rect x="6" y="6" width="25" height="25" rx="5.5" fill="${own.ig}" stroke="${own.ie}" stroke-width="1.5"/><g transform="translate(9.25 9.25) scale(.77)" fill="none" stroke="${own.ik}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`,
    );
  return picture(
    `<svg xmlns="http://www.w3.org/2000/svg" overflow="visible"${attrs.replace('currentColor', own.ik)}>${inner.replace(/var\(--(\w+)\)/g, (_, n: string) => own[n])}</svg>`,
  );
}
/** The same picture as `ToolIcon`, drawn for the image maker. */
async function toolIcon(icon: string, category: string): Promise<ReactNode> {
  const [a, b] = icon.split('>'),
    size = 248;
  if (!b)
    return <img src={await symbol(`t-${icon}`, await tint(`c-${category}`))} width={size} height={size} />;
  const sign = /^[a-z]/.test(b),
    back = await tint(typeClass(a)),
    front = await tint(typeClass(sign ? a : b));
  const plate = {
    position: 'absolute',
    display: 'flex',
    justifyContent: 'center',
    borderRadius: 38,
  } as const;
  return (
    <div style={{ display: 'flex', position: 'relative', width: size, height: size }}>
      <div
        style={{
          ...plate,
          left: 0,
          top: 0,
          width: 186,
          height: 186,
          paddingTop: 14,
          background: back,
          color: '#fff',
          fontSize: a.length > 5 ? 35 : a.length > 4 ? 41 : 50,
          lineHeight: 1,
        }}
      >
        {a}
      </div>
      <div
        style={{
          ...plate,
          left: 48,
          top: 74,
          width: 200,
          height: 174,
          alignItems: 'center',
          background: mix(front, 0.12, '#ffffff'),
          border: `10px solid ${mix(front, 0.88, '#000000')}`,
          color: mix(front, 0.58, '#000000'),
          fontSize: b.length > 3 ? 58 : 68,
        }}
      >
        {sign ? <img src={await symbol(b, front)} width={112} height={112} /> : b}
      </div>
    </div>
  );
}
const logo = picture(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="2" y="2" width="19" height="19" rx="6" fill="#0f9f8d" transform="rotate(-8 11 11)"/><rect x="11" y="11" width="19" height="19" rx="6" fill="#e8950c" fill-opacity=".82"/><path d="M12.4 21.5V17a6 6 0 0 1 6-6h3.4v4.6a6 6 0 0 1-6 6z" fill="#fff" fill-opacity=".78"/></svg>',
);
/** Daylight and beams, with the middle seen through a pane of frosted glass. */
function backdrop(c: string) {
  const scene = `<rect width="1200" height="630" fill="url(#day)"/>
    <path d="M250 0h190L80 630h-190z" fill="#fff" fill-opacity=".6"/><path d="M500 0h50L190 630h-50z" fill="#fff" fill-opacity=".6"/>
    <path d="M1010 0h230L880 630H650z" fill="${c}" fill-opacity=".5"/><path d="M930 0h46L616 630h-46z" fill="${c}" fill-opacity=".34"/>`;
  return picture(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><defs>
    <linearGradient id="day" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b4dcf4"/><stop offset=".5" stop-color="#dfebe6"/><stop offset="1" stop-color="#ffd2a8"/></linearGradient>
    <filter id="frost" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="22"/></filter>
    <filter id="soft" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur stdDeviation="16"/></filter>
    <clipPath id="pane"><rect x="56" y="48" width="1088" height="534" rx="52"/></clipPath></defs>
    ${scene}<rect x="66" y="74" width="1068" height="524" rx="52" fill="#0a3228" fill-opacity=".3" filter="url(#soft)"/>
    <g clip-path="url(#pane)"><g filter="url(#frost)">${scene}</g><rect width="1200" height="630" fill="#fff" fill-opacity=".62"/></g>
    <rect x="57.5" y="49.5" width="1085" height="531" rx="51" fill="none" stroke="#fff" stroke-width="3"/></svg>`);
}
/** `icon` is a tool's icon from the registry. A category passes its line icon with `line:` in front. */
export async function og(title: string, line: string, icon?: string, category = 'units') {
  const c = await tint(`c-${category}`),
    long = title.length > 17,
    art = !icon ? (
      <img src={logo} width={200} height={200} />
    ) : icon.startsWith('line:') ? (
      <img src={await symbol(icon.slice(5), c, true)} width={248} height={248} />
    ) : (
      await toolIcon(icon, category)
    );
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: ink,
        fontFamily: 'Share',
      }}
    >
      <img src={backdrop(c)} width={1200} height={630} style={{ position: 'absolute', left: 0, top: 0 }} />
      {/* A long name takes two lines, so its icon gives up some room. */}
      <div style={{ display: 'flex', ...(long ? { transform: 'scale(.76)', margin: '-34px 0' } : {}) }}>
        {art}
      </div>
      <div
        style={{
          display: 'flex',
          textAlign: 'center',
          justifyContent: 'center',
          maxWidth: 830,
          marginTop: 22,
          fontSize: title.length > 30 ? 66 : long ? 78 : 100,
          letterSpacing: -2.5,
          lineHeight: 1.05,
        }}
      >
        {title}
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          marginTop: 20,
          fontSize: 38,
          color: '#365049',
        }}
      >
        {icon && <img src={logo} width={46} height={46} />}
        {line}
      </div>
    </div>,
    { ...ogSize, fonts: [{ name: 'Share', data: await font, weight: 700 }] },
  );
}
export const brandLine = (text: string) => `${site.name}: ${text}`;
