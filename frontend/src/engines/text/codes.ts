import { UserError } from '../options.ts';
import type { TextEngine } from './types.ts';

const base = { binary: 2, octal: 8, decimal: 10, hex: 16, ascii: 10 } as const;
type Code = keyof typeof base;
const digits: Record<Code, RegExp> = {
  binary: /^[01]+$/,
  octal: /^[0-7]+$/,
  decimal: /^\d+$/,
  hex: /^[0-9a-f]+$/i,
  ascii: /^\d+$/,
};
const width = { binary: 8, octal: 3, decimal: 1, hex: 2, ascii: 1 } as const;

export const encodeText = (s: string, to: Code) =>
  [...new TextEncoder().encode(s)]
    .map((b) => b.toString(base[to]).toUpperCase().padStart(width[to], '0'))
    .join(' ');

export function decodeText(s: string, from: Code): string {
  const clean = s.replace(/0[xb]/gi, ' ').trim();
  let parts = clean.split(/[\s,]+/).filter(Boolean);
  // One long unbroken run of binary or hex: cut it into bytes.
  if (parts.length === 1 && (from === 'binary' || from === 'hex') && parts[0].length > width[from]) {
    if (parts[0].length % width[from])
      throw new UserError(`The ${from} text should be a multiple of ${width[from]} digits long.`);
    parts = parts[0].match(new RegExp(`.{${width[from]}}`, 'g'))!;
  }
  const bytes = parts.map((p) => {
    if (!digits[from].test(p)) throw new UserError(`“${p.slice(0, 20)}” is not a valid ${from} value.`);
    const n = parseInt(p, base[from]);
    if (n > 255)
      throw new UserError(
        `“${p.slice(0, 20)}” is too large. Each value should be one byte, up to 255 in decimal.`,
      );
    return n;
  });
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
  } catch {
    throw new UserError('Those values are not valid UTF-8 text.');
  }
}

/** Whole numbers of any size. Accepts a list separated by spaces, commas or new lines. */
export function convertNumber(s: string, from: Code, to: Code): string {
  const prefix = { binary: '0b', octal: '0o', decimal: '', hex: '0x', ascii: '' }[from];
  return s
    .split('\n')
    .map((line) =>
      line
        .trim()
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((raw) => {
          const neg = raw.startsWith('-');
          const p = raw.replace(/^-/, '').replace(/^0[xbo](?=.)/i, '');
          if (!digits[from].test(p))
            throw new UserError(`“${raw.slice(0, 24)}” is not a valid ${from} number.`);
          return (
            (neg ? '-' : '') +
            BigInt(prefix + p)
              .toString(base[to])
              .toUpperCase()
          );
        })
        .join(' '),
    )
    .join('\n');
}

const samples: Record<string, string> = { binary: '101010', octal: '52', decimal: '42', hex: '2A' };
const names = ['text', 'ascii', 'binary', 'octal', 'decimal', 'hex'] as const;

export const codes: Record<string, TextEngine> = {};
for (const a of names)
  for (const b of names) {
    if (a === b) continue;
    const byteWise = a === 'text' || b === 'text' || a === 'ascii' || b === 'ascii';
    const run = !byteWise
      ? (s: string) => convertNumber(s, a as Code, b as Code)
      : a === 'text'
        ? (s: string) => encodeText(s, b as Code)
        : b === 'text'
          ? (s: string) => decodeText(s, a as Code)
          : (s: string) => encodeText(decodeText(s, a as Code), b as Code);
    codes[`${a}-to-${b}`] = {
      mono: true,
      input: { sample: a === 'text' ? 'Hello' : byteWise ? encodeText('Hello', a as Code) : samples[a] },
      run,
    };
  }

const ones =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const tens = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const scales = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion'];
const under1000 = (n: number): string => {
  const out: string[] = [];
  if (n >= 100) {
    out.push(ones[Math.floor(n / 100)], 'hundred');
    n %= 100;
    if (n) out.push('and');
  }
  if (n >= 20) out.push(tens[Math.floor(n / 10)] + (n % 10 ? '-' + ones[n % 10] : ''));
  else if (n) out.push(ones[n]);
  return out.join(' ');
};
export function numberToWords(raw: string): string {
  const m = raw
    .trim()
    .replace(/,/g, '')
    .match(/^(-?)(\d+)(?:\.(\d+))?$/);
  if (!m) throw new UserError('Enter a number such as 1250 or 12.5.');
  if (m[2].replace(/^0+/, '').length > 21)
    throw new UserError('That number is too long. The limit is 21 digits before the decimal point.');
  let n = BigInt(m[2]);
  const groups: string[] = [];
  for (let i = 0; n > 0n; i++, n /= 1000n) {
    const g = Number(n % 1000n);
    if (g) groups.unshift(under1000(g) + (scales[i] ? ' ' + scales[i] : ''));
  }
  const whole = groups.length ? groups.join(' ') : 'zero';
  return (m[1] ? 'minus ' : '') + whole + (m[3] ? ' point ' + [...m[3]].map((d) => ones[+d]).join(' ') : '');
}
export function wordsToNumber(raw: string): string {
  const [whole, frac] = raw
    .toLowerCase()
    .replace(/[-,]/g, ' ')
    .split(/\bpoint\b/);
  let total = 0n,
    current = 0n,
    seen = false,
    neg = false;
  for (const w of whole.split(/\s+/).filter(Boolean)) {
    if (w === 'and' || (w === 'a' && !seen)) {
      if (w === 'a') {
        current = 1n;
        seen = true;
      }
      continue;
    }
    if (w === 'minus' || w === 'negative') {
      neg = true;
      continue;
    }
    const o = ones.indexOf(w),
      t = tens.indexOf(w),
      sc = scales.indexOf(w);
    if (o >= 0) current += BigInt(o);
    else if (t > 1) current += BigInt(t * 10);
    else if (w === 'hundred') current = (current || 1n) * 100n;
    else if (w === 'lakh' || w === 'lakhs') {
      total += (current || 1n) * 100000n;
      current = 0n;
    } else if (w === 'crore' || w === 'crores') {
      total = (total + (current || 1n)) * 10000000n;
      current = 0n;
    } else if (sc > 0) {
      total += (current || 1n) * 1000n ** BigInt(sc);
      current = 0n;
    } else throw new UserError(`“${w}” is not a number word I know.`);
    seen = true;
  }
  if (!seen) throw new UserError('Write a number in words, such as “two hundred and five”.');
  const dec = frac
    ?.trim()
    .split(/\s+/)
    .map((w) => {
      const o = ones.indexOf(w);
      if (o < 0 || o > 9) throw new UserError('After “point”, use single digits, such as “point two five”.');
      return o;
    })
    .join('');
  return (neg ? '-' : '') + (total + current).toString() + (dec ? '.' + dec : '');
}
const roman: [number, string][] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];
export function toRoman(raw: string): string {
  let n = Number(raw.trim());
  if (!Number.isInteger(n) || n < 1 || n > 3999) throw new UserError('Enter a whole number from 1 to 3999.');
  let out = '';
  for (const [v, s] of roman)
    while (n >= v) {
      out += s;
      n -= v;
    }
  return out;
}
export function fromRoman(raw: string): string {
  const s = raw.trim().toUpperCase();
  let i = 0,
    n = 0;
  for (const [v, r] of roman)
    while (s.startsWith(r, i)) {
      n += v;
      i += r.length;
    }
  if (!n || i !== s.length || toRoman(String(n)) !== s)
    throw new UserError('That is not a valid Roman numeral. Try something like MCMXCIV.');
  return String(n);
}
const perLine = (f: (s: string) => string) => (s: string) =>
  s
    .split('\n')
    .map((l) => (l.trim() ? f(l) : ''))
    .join('\n');
Object.assign(codes, {
  'number-to-words': { input: { sample: '1,250' }, run: perLine(numberToWords) },
  'words-to-number': { input: { sample: 'one thousand two hundred and fifty' }, run: perLine(wordsToNumber) },
  'number-to-roman': { input: { sample: '1994' }, run: perLine(toRoman) },
  'roman-to-number': { input: { sample: 'MCMXCIV' }, run: perLine(fromRoman) },
} satisfies Record<string, TextEngine>);
