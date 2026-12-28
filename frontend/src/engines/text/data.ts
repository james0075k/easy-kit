import { UserError, type Option } from '../options.ts';
import type { TextEngine } from './types.ts';

type Json = null | string | number | boolean | Json[] | { [k: string]: Json };

export function parseJson(s: string): Json {
  try {
    return JSON.parse(s);
  } catch (e) {
    const msg = (e as Error).message;
    // Engines word this differently. Work out the position ourselves when they give one.
    const at = msg.match(/position (\d+)/)?.[1];
    const lc = msg.match(/line (\d+) column (\d+)/);
    let where = '';
    if (at) {
      const before = s.slice(0, +at);
      where = ` at line ${before.split('\n').length}, column ${+at - before.lastIndexOf('\n')}`;
    } else if (lc) where = ` at line ${lc[1]}, column ${lc[2]}`;
    const why = msg
      .replace(/^JSON\.parse:\s*/, '')
      .replace(/\s*(in JSON )?at (position|line).*$/, '')
      .replace(/, ?".*" is not valid JSON$/s, '')
      .replace(/, ?\.{3}.*is not valid JSON$/s, '');
    throw new UserError(`This is not valid JSON. ${why}${where}.`);
  }
}
const sortKeys = (v: Json): Json =>
  Array.isArray(v)
    ? v.map(sortKeys)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, sortKeys(v[k])]),
        )
      : v;

export function parseTable(s: string, sep: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = '',
    quoted = false;
  const t = s.replace(/^\ufeff/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (quoted) throw new UserError('A quoted value is never closed. Look for a missing " character.');
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== ''));
}
export function tableToJson(s: string, sep: string, types: boolean): Json {
  const [head, ...rows] = parseTable(s, sep);
  if (!head) return [];
  // Leading zeros and very long digits stay as text, so phone numbers and ids survive.
  const conv = (c: string): Json =>
    !types
      ? c
      : c === ''
        ? null
        : c === 'true'
          ? true
          : c === 'false'
            ? false
            : /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(c)
              ? Number(c)
              : c;
  return rows.map((r) =>
    Object.fromEntries(head.map((h, i) => [h.trim() || `column${i + 1}`, conv(r[i] ?? '')])),
  );
}
const flat = (v: Json, path = '', out: Record<string, string> = {}) => {
  if (v && typeof v === 'object' && !Array.isArray(v))
    for (const k of Object.keys(v)) flat(v[k], path ? `${path}.${k}` : k, out);
  else out[path || 'value'] = v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  return out;
};
export function jsonToTable(s: string, sep: string): string {
  const v = parseJson(s);
  const list = (Array.isArray(v) ? v : [v]).map((x) => flat(x));
  const head = [...new Set(list.flatMap((r) => Object.keys(r)))];
  const esc = (c: string) =>
    sep === '\t'
      ? c.replace(/[\t\r\n]+/g, ' ')
      : /["\n\r]/.test(c) || c.includes(sep) || /^\s|\s$/.test(c)
        ? `"${c.replace(/"/g, '""')}"`
        : c;
  return [head, ...list.map((r) => head.map((h) => r[h] ?? ''))].map((r) => r.map(esc).join(sep)).join('\n');
}
const xmlEsc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!,
  );
export function jsonToXml(v: Json, root = 'root'): string {
  const tag = (k: string) => {
    const t = k.trim().replace(/[^\p{L}\p{N}_.-]+/gu, '_');
    return /^[\p{L}_]/u.test(t) ? t : `_${t}`;
  };
  const walk = (k: string, x: Json, pad: string): string => {
    const t = tag(k);
    if (Array.isArray(x)) return x.map((y) => walk(k, y, pad)).join('\n') || `${pad}<${t}/>`;
    if (x === null) return `${pad}<${t}/>`;
    if (typeof x === 'object') {
      const inner = Object.entries(x)
        .map(([a, b]) => walk(a, b, pad + '  '))
        .join('\n');
      return inner ? `${pad}<${t}>\n${inner}\n${pad}</${t}>` : `${pad}<${t}/>`;
    }
    return `${pad}<${t}>${xmlEsc(String(x))}</${t}>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n${walk(root, Array.isArray(v) ? { item: v } : v, '')}`;
}
export function xmlToJson(s: string): Json {
  const doc = new DOMParser().parseFromString(s, 'application/xml');
  const bad = doc.querySelector('parsererror');
  if (bad)
    throw new UserError(
      `This is not valid XML. ${bad.textContent?.match(/error on line.*?(?=\n|$)/)?.[0] ?? ''}`.trim(),
    );
  const walk = (el: Element): Json => {
    const o: Record<string, Json> = {};
    for (const a of el.attributes) o[`@${a.name}`] = a.value;
    for (const c of el.children) {
      const v = walk(c);
      const had = o[c.nodeName];
      o[c.nodeName] = had === undefined ? v : Array.isArray(had) ? [...had, v] : [had, v];
    }
    const text = [...el.childNodes]
      .filter((n) => n.nodeType === 3 || n.nodeType === 4)
      .map((n) => n.nodeValue)
      .join('')
      .trim();
    if (!Object.keys(o).length) return text || null;
    if (text) o['#text'] = text;
    return o;
  };
  return { [doc.documentElement.nodeName]: walk(doc.documentElement) };
}
function jsonToLines(v: Json, pad = ''): string {
  if (v === null || typeof v !== 'object') return `${pad}${v ?? 'none'}`;
  const entries: [string, Json][] = Array.isArray(v) ? v.map((x, i) => [`${i + 1}`, x]) : Object.entries(v);
  if (!entries.length) return `${pad}(empty)`;
  return entries
    .map(([k, x]) =>
      x && typeof x === 'object'
        ? `${pad}${k}:\n${jsonToLines(x, pad + '  ')}`
        : `${pad}${k}: ${x ?? 'none'}`,
    )
    .join('\n');
}

const js = '[{"id":1,"name":"Asha","city":"Pokhara"},{"id":2,"name":"Ben","city":"Leeds"}]';
const csv = 'id,name,city\n1,Asha,Pokhara\n2,Ben,"Leeds, UK"';
const types = [
  { id: 'types', label: 'Read numbers and true/false as values', type: 'checkbox', default: true },
] as const;
const indent: Option = {
  id: 'indent',
  label: 'Indent',
  type: 'select',
  default: '2',
  choices: [
    ['2', '2 spaces'],
    ['4', '4 spaces'],
    ['tab', 'Tab'],
  ],
};
const pretty = (v: Json, i: unknown = '2') => JSON.stringify(v, null, i === 'tab' ? '\t' : Number(i));

export const data: Record<string, TextEngine> = {
  'json-formatter': {
    mono: true,
    ext: 'json',
    input: { sample: js },
    options: [indent, { id: 'sort', label: 'Sort keys A to Z', type: 'checkbox', default: false }],
    run: (s, v) => {
      const j = parseJson(s);
      return pretty(v.sort ? sortKeys(j) : j, v.indent);
    },
  },
  'json-validator': {
    mono: true,
    input: { sample: js },
    run: (s) => {
      const v = parseJson(s);
      let keys = 0,
        depth = 0;
      const walk = (x: Json, d: number) => {
        depth = Math.max(depth, d);
        if (x && typeof x === 'object')
          for (const y of Object.values(x)) {
            keys++;
            walk(y, d + 1);
          }
      };
      walk(v, 0);
      return {
        rows: [
          ['Result', 'Valid JSON'],
          ['Top level', Array.isArray(v) ? `List of ${v.length}` : v === null ? 'null' : typeof v],
          ['Values inside', String(keys)],
          ['Deepest level', String(depth)],
          ['Size', `${new TextEncoder().encode(s).length.toLocaleString('en')} bytes`],
        ],
      };
    },
  },
  'json-minify': {
    mono: true,
    ext: 'json',
    input: { sample: pretty(JSON.parse(js)) },
    run: (s) => JSON.stringify(parseJson(s)),
  },
  'json-to-csv': { mono: true, ext: 'csv', input: { sample: js }, run: (s) => jsonToTable(s, ',') },
  'json-to-tsv': { mono: true, ext: 'tsv', input: { sample: js }, run: (s) => jsonToTable(s, '\t') },
  'json-to-xml': {
    mono: true,
    ext: 'xml',
    input: { sample: js },
    options: [{ id: 'root', label: 'Outer tag', type: 'text', default: 'root' }],
    run: (s, v) => jsonToXml(parseJson(s), String(v.root) || 'root'),
  },
  'json-to-text': { mono: true, ext: 'txt', input: { sample: js }, run: (s) => jsonToLines(parseJson(s)) },
  'csv-to-json': {
    mono: true,
    ext: 'json',
    input: { sample: csv },
    options: [
      ...types,
      {
        id: 'sep',
        label: 'Separator',
        type: 'select',
        default: ',',
        choices: [
          [',', 'Comma'],
          [';', 'Semicolon'],
          ['|', 'Pipe'],
        ],
      },
    ],
    run: (s, v) => pretty(tableToJson(s, String(v.sep), !!v.types)),
  },
  'tsv-to-json': {
    mono: true,
    ext: 'json',
    input: { sample: 'id\tname\n1\tAsha\n2\tBen' },
    options: [...types],
    run: (s, v) => pretty(tableToJson(s, '\t', !!v.types)),
  },
  'xml-to-json': {
    mono: true,
    ext: 'json',
    input: { sample: '<people>\n  <person id="1">Asha</person>\n  <person id="2">Ben</person>\n</people>' },
    run: (s) => pretty(xmlToJson(s)),
  },
};
