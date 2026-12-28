import { PDFDocument, PDFName, PDFString, StandardFonts, degrees } from '@cantoo/pdf-lib';
import { OPS, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { find, readPage, spans, type PageText, type Want } from '../src/engines/files/pdf-find';

const hits = (s: string, want: Want) => spans(s, want).map(([a, b]) => s.slice(a, b));
const word = (text: string, whole = false): Want => ({ kind: 'text', text, whole });
const read = async (d: PDFDocument): Promise<PageText[]> => {
  const doc = await getDocument({ data: await d.save(), verbosity: 0 }).promise,
    out = [];
  for (let i = 1; i <= doc.numPages; i++) out.push(await readPage(await doc.getPage(i), OPS));
  return out;
};

describe('patterns', () => {
  it('emails', () => {
    expect(
      hits('Write to asha.rai+pdf@mail.example.com.np, or (b_c@x.org). Not @asha or a @ b.', {
        kind: 'email',
      }),
    ).toEqual(['asha.rai+pdf@mail.example.com.np', 'b_c@x.org']);
  });
  it('phone numbers', () => {
    const yes = [
      '+977 9841234567',
      '9841234567',
      '01-4123456',
      '(555) 123-4567',
      '+44 (0)20 7946 0958',
      '555-123-4567',
    ];
    for (const p of yes) expect(hits(`Call ${p}, please`, { kind: 'phone' }), p).toEqual([p]);
    const no = [
      '2026-01-02',
      '12/05/2024',
      '2019-2021',
      'Rs 1,234,567.00',
      '3.14159265',
      '1234567',
      '4111 1111 1111 1111',
    ];
    for (const p of no) expect(hits(`On ${p} it was`, { kind: 'phone' }), p).toEqual([]);
  });
  it('card numbers', () => {
    for (const c of ['4111 1111 1111 1111', '4111111111111111', '3782-822463-10005', '1234 5678 9012 3456'])
      expect(hits(`Card ${c}.`, { kind: 'card' }), c).toEqual([c]);
    expect(hits('Order 1234567890123 and 2019\n2020\n2021\n2022', { kind: 'card' })).toEqual([]);
  });
  it('words, with accents, digits, hyphens and signs', () => {
    const s = 'JOSE went. confi-\ndential Ram, program, C++ (x) and १२३';
    const plain = 'JOSE went. confi-\ndential Ram, program, C++ (x) and 123';
    expect(hits(s, word('josé'))).toEqual(['JOSE']);
    expect(hits(s, word('confidential'))).toEqual(['confi-\ndential']);
    expect(hits(s, word('ram'))).toEqual(['Ram', 'ram']);
    expect(hits(s, word('ram', true))).toEqual(['Ram']);
    expect(hits(s, word('c++ (x)'))).toEqual(['C++ (x)']);
    expect(hits(plain, word('१२३'))).toEqual(['123']);
    expect(hits(s, word('  '))).toEqual([]);
  });
});

describe('places on the page', () => {
  it('puts boxes exactly over the letters, on straight, turned and slanted pages', async () => {
    for (const turn of [0, 90, 180, 270]) {
      const d = await PDFDocument.create(),
        f = await d.embedFont(StandardFonts.Helvetica),
        p = d.addPage([400, 600]);
      p.setRotation(degrees(turn));
      p.drawText('iiiiWWWW secret end', { x: 40, y: 500, size: 20, font: f });
      const [m, ...more] = find(await read(d), word('secret'));
      expect(more).toEqual([]);
      const x = 40 + f.widthOfTextAtSize('iiiiWWWW ', 20),
        w = f.widthOfTextAtSize('secret', 20);
      // The box as it lies on the unturned page.
      const [a, b, c, e] = m.boxes[0],
        flat = {
          0: [a, 600 - e, c, 600 - b],
          90: [b, a, e, c],
          180: [400 - c, b, 400 - a, e],
          270: [400 - e, 600 - c, 400 - b, 600 - a],
        }[turn]!;
      expect(flat[0]).toBeLessThan(x);
      expect(flat[0]).toBeGreaterThan(x - 3);
      expect(flat[2]).toBeGreaterThan(x + w);
      expect(flat[2]).toBeLessThan(x + w + 3);
      expect(flat[1]).toBeLessThan(496);
      expect(flat[1]).toBeGreaterThan(490);
      expect(flat[3]).toBeGreaterThan(514);
      expect(flat[3]).toBeLessThan(522);
    }
  });
  it('follows spacing, scaling, kerning and nested drawings', async () => {
    const d = await PDFDocument.create(),
      f = await d.embedFont(StandardFonts.Helvetica),
      p = d.addPage([600, 400]);
    p.drawText(' ', { x: 0, y: 0, size: 5, font: f });
    const name = p.node.normalizedEntries().Font.keys()[0].asString();
    const ctx = d.context;
    const form = ctx.register(
      ctx.stream(`BT ${name} 10 Tf 5 Ts 1 0 0 1 10 10 Tm (nested secret) Tj ET`, {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, 0, 300, 100],
        Matrix: [2, 0, 0, 2, 100, 0],
        Resources: {
          Font: { [name.slice(1)]: p.node.normalizedEntries().Font.get(PDFName.of(name.slice(1))) },
        },
      }),
    );
    p.node.setXObject(PDFName.of('Fx'), form);
    p.node.addContentStream(
      ctx.register(
        ctx.stream(
          `q BT ${name} 10 Tf 3 Tc 7 Tw 150 Tz 1 0 0 1 20 300 Tm [(a b sec) -100 (ret)] TJ ET Q ` +
            `BT ${name} 1 Tf 12 0 0 12 20 200 Tm 1.5 TL (one) Tj T* (secret) Tj ET q 1 0 0 1 0 50 cm /Fx Do Q`,
        ),
      ),
    );
    const m = find(await read(d), word('secret'));
    expect(m).toHaveLength(3);
    const w = (s: string, z: number) => f.widthOfTextAtSize(s, z);
    const near = (box: number[], x0: number, x1: number, base: number) => {
      expect(Math.abs(box[0] - x0)).toBeLessThan(2.5);
      expect(Math.abs(box[2] - x1)).toBeLessThan(6);
      expect(box[2]).toBeGreaterThan(x1);
      expect(box[1]).toBeLessThan(400 - base);
      expect(box[3]).toBeGreaterThan(400 - base);
    };
    const start = 20 + (w('a b ', 10) + 4 * 3 + 2 * 7) * 1.5;
    near(m[0].boxes[0], start, start + (w('secret', 10) + 5 * 3 + 1) * 1.5, 300);
    near(m[1].boxes[0], 20, 20 + w('secret', 12), 182);
    near(m[2].boxes[0], 100 + 2 * (10 + w('nested ', 10)), 100 + 2 * (10 + w('nested secret', 10)), 50 + 30);
  });
  it('finds wrapped phrases, letters out of order, letters drawn twice, answers, comments and links', async () => {
    const d = await PDFDocument.create(),
      f = await d.embedFont(StandardFonts.Helvetica),
      p = d.addPage([400, 400]),
      put = (s: string, x: number, y: number) => p.drawText(s, { x, y, size: 12, font: f });
    put('Signed by Asha', 40, 360);
    put('Rai today', 40, 344);
    const word1 = [...'hidden'].map((c, i) => ({ c, x: 40 + f.widthOfTextAtSize('hidden'.slice(0, i), 12) }));
    for (const i of [3, 0, 5, 1, 4, 2]) put(word1[i].c, word1[i].x, 300);
    for (const [i, c] of [...'twice'].entries())
      for (const off of [0, 0.4]) put(c, 40 + f.widthOfTextAtSize('twice'.slice(0, i), 12) + off, 270);
    const t = d.getForm().createTextField('who');
    t.setText('fieldword');
    t.addToPage(p, { x: 40, y: 200, width: 200, height: 20 });
    const note = (o: object) =>
      d.context.register(d.context.obj({ Type: 'Annot', Rect: [40, 100, 90, 120], ...o } as never));
    const list = p.node.Annots()!;
    list.push(note({ Subtype: 'Text', Contents: PDFString.of('a commentword here') }));
    list.push(note({ Subtype: 'Link', A: { S: 'URI', URI: PDFString.of('mailto:link@x.org') } }));
    const pages = await read(d);
    const phrase = find(pages, word('asha rai'));
    expect(phrase).toHaveLength(1);
    expect(phrase[0].boxes).toHaveLength(2);
    expect(phrase[0].before).toBe('Signed by ');
    expect(phrase[0].after).toMatch(/^ today .* …$/);
    expect(find(pages, word('hidden'))).toHaveLength(1);
    expect(find(pages, word('twice'))).toHaveLength(1);
    expect(find(pages, word('fieldword'))).toHaveLength(1);
    expect(find(pages, word('commentword')).map((m) => m.hidden)).toEqual(['comment']);
    expect(find(pages, { kind: 'email' }).map((m) => [m.text, m.hidden])).toEqual([
      ['link@x.org', 'link address'],
    ]);
    expect(find(pages, word('twice'), find(pages, word('twice')))).toEqual([]);
    expect(pages[0].unread).toBe(false);
  });
  it('knows a scan from an empty page', async () => {
    const d = await PDFDocument.create(),
      png = await d.embedPng(
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      );
    d.addPage([400, 400]);
    d.addPage([400, 400]).drawImage(png, { x: 0, y: 0, width: 400, height: 400 });
    const mixed = d.addPage([400, 400]);
    mixed.drawImage(png, { x: 0, y: 20, width: 400, height: 380 });
    mixed.drawText('Page 3', { x: 10, y: 5, size: 8 });
    expect((await read(d)).map((p) => p.unread)).toEqual([false, true, true]);
  });
});
