import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { typeClass } from '../src/components/Icon';
import { defaults } from '../src/engines/options';
import { age, calcEngines, loan } from '../src/engines/calc';
import { textEngines } from '../src/engines/text';
import { hex, md5, phpass } from '../src/engines/text/hash';
import { convertUnit, formatNumber, unitGroups } from '../src/engines/units';
import { fits, formats, kind } from '../src/lib/files';
import { imageEngines } from '../src/engines/files/image';
import { photoDetails, withDetails } from '../src/engines/files/exif';
import { isP3 } from '../src/engines/files/heic';
import { pdfEngines } from '../src/engines/files/pdf';
import { getTool, nextTools, search, takesMany, tools } from '../src/tools/registry';

const run = async (slug: string, input?: string, v = {}) => {
  const e = textEngines[slug];
  const r = await e.run(input ?? (e.input ? e.input.sample : ''), { ...defaults(e.options), ...v });
  return typeof r === 'string' ? r : (r.text ?? Object.fromEntries(r.rows!));
};
const unit = (g: string, n: number, a: string, b: string) => {
  const u = unitGroups[g].units;
  return convertUnit(
    n,
    u.find((x) => x[0] === a)!,
    u.find((x) => x[0] === b)!,
  );
};

describe('registry', () => {
  it('has unique slugs and an engine behind every simple tool', () => {
    expect(new Set(tools.map((t) => t.slug)).size).toBe(tools.length);
    for (const t of tools) {
      if (t.runner === 'text') expect(textEngines[t.slug], t.slug).toBeDefined();
      if (t.runner === 'unit') expect(unitGroups[t.slug], t.slug).toBeDefined();
      if (t.runner === 'calc') expect(calcEngines[t.slug], t.slug).toBeDefined();
    }
  });
  it('finds tools by name and by keyword', () => {
    expect(search('merge')[0].slug).toBe('merge-pdf');
    expect(search('emi')[0].slug).toBe('loan-calculator');
    expect(search('kg to lb')[0].slug).toBe('weight-converter');
    expect(search('jpg to pdf')[0].slug).toBe('jpg-to-pdf');
    expect(search('word to pdf')[0].slug).toBe('word-to-pdf');
    expect(search('zzzz')).toEqual([]);
    expect(getTool('nope')).toBeUndefined();
  });
});

describe('text', () => {
  // XML and HTML decode need a real browser parser. tests/e2e covers them.
  const needsDom = ['xml-to-json', 'html-decode'];
  for (const slug of Object.keys(textEngines).filter((s) => getTool(s) && !needsDom.includes(s)))
    it(`${slug} handles its own sample`, async () => {
      expect(await run(slug)).toBeTruthy();
    });

  it('counts words', async () =>
    expect(await run('word-counter', 'One two. Three?\n\nFour')).toMatchObject({
      Words: '4',
      Sentences: '3',
      Paragraphs: '2',
    }));
  it('counts Nepali words', async () =>
    expect(await run('word-counter', 'नमस्ते संसार।')).toMatchObject({ Words: '2', Sentences: '1' }));
  it('changes case', async () => {
    expect(await run('case-converter', 'helloWorld again', { mode: 'snake' })).toBe('hello_world_again');
    expect(await run('case-converter', "don't STOP", { mode: 'title' })).toBe("Don't Stop");
  });
  it('makes slugs', async () =>
    expect(await run('text-to-slug')).toBe('creme-brulee-and-coffee-10-best-cafes'));
  it('round-trips codes, including emoji', async () => {
    for (const c of ['binary', 'octal', 'hex', 'decimal', 'ascii'])
      expect(await run(`${c}-to-text`, (await run(`text-to-${c}`, 'Hé 👋')) as string)).toBe('Hé 👋');
    expect(await run('text-to-binary', 'A')).toBe('01000001');
    expect(await run('hex-to-text', '48656c6c6f')).toBe('Hello');
  });
  it('converts numbers of any size', async () => {
    expect(await run('hex-to-decimal', 'FFFFFFFFFFFFFFFFFFFF')).toBe('1208925819614629174706175');
    expect(await run('decimal-to-hex', '255')).toBe('FF');
    await expect(run('binary-to-decimal', '102')).rejects.toThrow('not a valid binary');
  });
  it('spells and reads numbers', async () => {
    expect(await run('number-to-words', '1,234,005.07')).toBe(
      'one million two hundred and thirty-four thousand five point zero seven',
    );
    expect(await run('words-to-number', 'two lakh fifty thousand')).toBe('250000');
    for (const n of ['0', '19', '100', '1001', '987654321'])
      expect(await run('words-to-number', (await run('number-to-words', n)) as string)).toBe(n);
  });
  it('handles Roman numerals', async () => {
    for (let n = 1; n < 4000; n += 37)
      expect(await run('roman-to-number', (await run('number-to-roman', String(n))) as string)).toBe(
        String(n),
      );
    await expect(run('roman-to-number', 'IIII')).rejects.toThrow();
  });
  it('converts tables both ways', async () => {
    const j = (await run('csv-to-json', 'id,note\n007,"a, ""b""\nc"\n5,x')) as string;
    expect(JSON.parse(j)).toEqual([
      { id: '007', note: 'a, "b"\nc' },
      { id: 5, note: 'x' },
    ]);
    expect(await run('json-to-csv', j)).toBe('id,note\n007,"a, ""b""\nc"\n5,x');
  });
  it('points to JSON errors', async () => {
    await expect(run('json-formatter', '{\n "a": 1,\n}')).rejects.toThrow(/line 3/);
  });
  it('hashes', async () => {
    const e = (s: string) => new TextEncoder().encode(s);
    expect(hex(md5(e('')))).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(hex(md5(e('a'.repeat(200))))).toBe('887f30b43b2867f4a9accceee7d16e6c');
    expect(phpass('test12345', 'IQRaTwmf', 11)).toBe('$P$9IQRaTwmfeRo7ud9Fh4E2PdI0S3r.L0');
  });
  it('minifies without breaking inline spaces', async () => {
    expect(await run('html-minifier')).toBe('<main><h1>Hello</h1><p>Some <b>bold</b> text</p></main>');
    expect(await run('html-minifier', '<pre> a\n b </pre>')).toBe('<pre> a\n b </pre>');
  });
  it('unpacks JavaScript', async () => {
    const r = (await run('javascript-deobfuscator')) as string;
    expect(r).toContain('Hello');
  });
  it('converts subtitles', async () => {
    const srt = (await run('vtt-to-srt')) as string;
    expect(srt).toContain('00:00:01,000 --> 00:00:04,000');
    expect(await run('srt-to-vtt', srt)).toContain('WEBVTT');
  });
  it('converts colours', async () => {
    expect(await run('hex-to-rgb', '#abc')).toBe('rgb(170, 187, 204)');
    expect(await run('rgb-to-hex', '26 158 143')).toBe('#1A9E8F');
  });
  it('makes valid v7 UUIDs', async () =>
    expect(await run('uuid-generator', '', { v: '7', n: 1 })).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    ));
});

describe('units', () => {
  it('matches known values', () => {
    expect(unit('length-converter', 1, 'mi', 'km')).toBeCloseTo(1.609344, 9);
    expect(unit('temperature-converter', -40, '°C', '°F')).toBeCloseTo(-40);
    expect(unit('temperature-converter', 0, 'K', '°R')).toBeCloseTo(0);
    expect(unit('pace-converter', 5, 'min/km', 'km/h')).toBeCloseTo(12);
    expect(unit('area-converter', 1, 'ropani', 'aana')).toBeCloseTo(16);
    expect(unit('area-converter', 1, 'bigha', 'kattha')).toBeCloseTo(20);
    expect(unit('charge-converter', 1000, 'mAh', 'C')).toBeCloseTo(3600);
  });
  it('round-trips every unit and names valid defaults', () => {
    for (const [slug, g] of Object.entries(unitGroups)) {
      expect(getTool(slug), slug).toBeDefined();
      expect(g.units.some((u) => u[0] === g.from) && g.units.some((u) => u[0] === g.to), slug).toBe(true);
      expect(new Set(g.units.map((u) => u[0])).size, slug).toBe(g.units.length);
      for (const a of g.units)
        for (const b of g.units) expect(convertUnit(convertUnit(7, a, b), b, a) / 7).toBeCloseTo(1, 9);
    }
  });
  it('formats', () => {
    expect(formatNumber(1234.5)).toBe('1,234.5');
    expect(formatNumber(1e-9)).toBe('1e-9');
  });
});

describe('calculators', () => {
  for (const [slug, e] of Object.entries(calcEngines))
    it(`${slug} gives an answer`, () =>
      expect(e.run({ ...defaults(e.options), on: '2026-12-28' }).length).toBeGreaterThan(0));
  it('works out ages across month ends', () => {
    expect(age('2000-01-31', '2001-03-01')).toMatchObject({ y: 1, m: 1 });
    expect(age('2000-02-29', '2026-02-28')).toMatchObject({ y: 25, m: 11 });
  });
  it('works out a loan', () => expect(loan(100000, 6, 360).pay).toBeCloseTo(599.55, 2));
  it('grosses up PayPal fees', () => {
    const e = calcEngines['paypal-fee-calculator'];
    const r = Object.fromEntries(e.run(defaults(e.options)));
    expect(r['Fee']).toBe('$3.98');
  });
});

describe('tool icons', () => {
  const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8'),
    sprite = readFileSync(new URL('../public/icons.svg', import.meta.url), 'utf8');
  const pairs = tools.filter((t) => t.icon.includes('>')).map((t) => t.icon.split('>')),
    labels = [...new Set(pairs.flat().filter((l) => !/^[a-z]/.test(l)))];
  it('has a picture for every tool', () => {
    const wanted = tools.flatMap((t) =>
      t.icon.includes('>') ? t.icon.split('>').filter((l) => /^[a-z]/.test(l)) : [`t-${t.icon}`],
    );
    expect(wanted.filter((w) => !sprite.includes(`<symbol id="${w}"`))).toEqual([]);
  });
  it('gives every format a colour that white text can be read on', () => {
    const light = (hex: string) => {
      const [r, g, b] = [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const poor = labels.filter((l) => {
      const hex = new RegExp(`\\.${typeClass(l)} \\{\\s*--c: (#[0-9a-f]{6});`).exec(css)?.[1];
      return !hex || 1.05 / (light(hex) + 0.05) < 4.5;
    });
    expect(poor).toEqual([]);
  });
  it('gives no two tools of one kind the same icon', () => {
    const seen = tools.map((t) => `${t.category} ${t.icon}`);
    expect(seen.filter((s, i) => seen.indexOf(s) !== i)).toEqual([]);
  });
});

describe('passing files on', () => {
  const engines = { ...pdfEngines, ...imageEngines };
  it('knows which tools take several files', () => {
    const many = Object.keys(engines).filter((k) => engines[k].multiple);
    expect([...takesMany].sort()).toEqual(many.sort());
  });
  it('only offers tools that can open the result', () => {
    for (const k of ['pdf', 'image'] as const)
      for (const n of [1, 3])
        for (const t of nextTools(k, n, '')) {
          expect(t.accepts, t.slug).toContain(k);
          if (n > 1) expect(takesMany.has(t.slug), t.slug).toBe(true);
        }
    expect(nextTools('pdf', 1, 'protect-pdf')).toEqual([]);
    expect(nextTools('pdf', 1, 'word-to-pdf').map((t) => t.slug)).not.toContain('pdf-to-word');
  });
  it('checks dropped files against the accepted types', () => {
    const f = (name: string, type = '') => new File(['x'], name, { type });
    expect(fits(f('A.PDF'), '.pdf,application/pdf')).toBe(true);
    expect(fits(f('a.txt', 'text/plain'), '.pdf,application/pdf')).toBe(false);
    expect(fits(f('a.heic'), 'image/*')).toBe(true);
    expect(fits(f('a.jpg', 'image/jpeg'), 'image/jpeg,image/png')).toBe(true);
    expect(formats('.pdf,application/pdf')).toBe('PDF files');
    expect(formats('image/jpeg,image/png,image/gif')).toBe('JPG, PNG and GIF files');
    expect(kind('a.docx')).toBe('word');
    expect(kind('IMG_1.HEIC')).toBe('heic');
  });
});

describe('photo details', () => {
  const tiff = (little: boolean) => {
    const b = new Uint8Array(4 + 140),
      v = new DataView(b.buffer, 4),
      entry = (at: number, tag: number, type: number, count: number, value: number) => {
        v.setUint16(at, tag, little);
        v.setUint16(at + 2, type, little);
        v.setUint32(at + 4, count, little);
        if (type === 3) v.setUint16(at + 8, value, little);
        else v.setUint32(at + 8, value, little);
      };
    b.set(little ? [0x49, 0x49] : [0x4d, 0x4d], 4);
    v.setUint16(2, 42, little);
    v.setUint32(4, 8, little);
    v.setUint16(8, 4, little);
    entry(10, 0x010f, 2, 8, 100);
    entry(22, 0x0112, 3, 1, 6);
    entry(34, 0xa431, 2, 8, 100);
    entry(46, 0x8825, 4, 1, 64);
    v.setUint16(64, 1, little);
    entry(66, 2, 5, 3, 110);
    b.set(new TextEncoder().encode('Camera1\0'), 104);
    return b;
  };
  /** What a JPG holds after its "Exif" mark, with the four bytes HEIC puts in front. */
  const again = (s: Uint8Array) => new Uint8Array([0, 0, 0, 0, ...s.subarray(10)]);
  it('drops the location, the rotation and unknown fields', () => {
    for (const little of [true, false]) {
      const r = photoDetails(tiff(little), false);
      expect(r.hadLocation).toBe(true);
      const text = new TextDecoder('latin1').decode(r.segment!);
      expect(text).toContain('Camera1');
      // One field only: the maker. Without a rotation field the upright photo is not turned again.
      expect(new DataView(r.segment!.buffer).getUint16(18, little)).toBe(1);
      expect(photoDetails(again(r.segment!), true).hadLocation).toBe(false);
      const kept = photoDetails(tiff(little), true);
      expect(photoDetails(again(kept.segment!), true).hadLocation).toBe(true);
    }
  });
  it('survives damaged data', () => {
    const whole = tiff(true);
    for (let n = 0; n < whole.length; n++) expect(() => photoDetails(whole.slice(0, n), true)).not.toThrow();
    for (let i = 0; i < whole.length; i++) {
      const b = whole.slice();
      b[i] = 0xff;
      expect(() => photoDetails(b, true)).not.toThrow();
    }
    expect(isP3(new Uint8Array(200).fill(255))).toBe(false);
  });
  it('goes in at the front of a JPG', () => {
    expect([...withDetails(new Uint8Array([255, 216, 1]), new Uint8Array([9]))]).toEqual([255, 216, 9, 1]);
  });
});
