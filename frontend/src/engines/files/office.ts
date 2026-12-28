import { strToU8, zipSync } from 'fflate';
import type { Block, Line } from './pdf-text.ts';

const esc = (s: string) =>
  s
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
const col = (n: number): string =>
  (n >= 26 ? col(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26));
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS = 'http://schemas.openxmlformats.org';

/** A small workbook writer. Plain numbers become numbers; everything else stays text. */
export function workbook(sheets: { name: string; rows: string[][] }[]): Blob {
  const f: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `${X}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    ),
    '_rels/.rels': strToU8(
      `${X}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    'xl/workbook.xml': strToU8(
      `${X}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `${X}<Relationships xmlns="${NS}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
    ),
  };
  sheets.forEach((s, i) => {
    const wide: number[] = [];
    const rows = s.rows
      .map(
        (r, y) =>
          `<row r="${y + 1}">${r
            .map((c, x) => {
              if (!c) return '';
              if (r.length > 1) wide[x] = Math.min(60, Math.max(wide[x] ?? 8, c.length + 2));
              const n = c.replace(/(?<=\d),(?=\d{3}\b)/g, '');
              return /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(n)
                ? `<c r="${col(x)}${y + 1}"><v>${n}</v></c>`
                : `<c r="${col(x)}${y + 1}" t="inlineStr"><is><t xml:space="preserve">${esc(c)}</t></is></c>`;
            })
            .join('')}</row>`,
      )
      .join('');
    const cols = Array.from(
      wide,
      (w, x) => `<col min="${x + 1}" max="${x + 1}" width="${w ?? 10}" customWidth="1"/>`,
    ).join('');
    f[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(
      `${X}<worksheet xmlns="${NS}/spreadsheetml/2006/main">${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${rows}</sheetData></worksheet>`,
    );
  });
  return new Blob([zipSync(f) as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
export async function wordDocument(pages: Block[][]): Promise<Blob> {
  const d = await import('docx');
  const heading = {
    h1: d.HeadingLevel.HEADING_1,
    h2: d.HeadingLevel.HEADING_2,
    h3: d.HeadingLevel.HEADING_3,
  } as const;
  const children = pages.flatMap((blocks, i) => {
    const list = blocks.length ? blocks : [{ kind: 'p', runs: [], text: '' } as Block];
    return list.map(
      (b, j) =>
        new d.Paragraph({
          pageBreakBefore: i > 0 && j === 0,
          spacing: { after: b.kind === 'li' ? 60 : 140 },
          heading: b.kind in heading ? heading[b.kind as 'h1'] : undefined,
          ...(b.kind === 'li'
            ? b.ordered
              ? { numbering: { reference: 'n', level: 0 } }
              : { bullet: { level: 0 } }
            : {}),
          children: b.runs.map(
            (r) =>
              new d.TextRun({
                bold: r.bold || undefined,
                italics: r.italic || undefined,
                children: r.text.split('\t').flatMap((t, k) => (k ? [new d.Tab(), t] : [t])),
              }),
          ),
        }),
    );
  });
  return d.Packer.toBlob(
    new d.Document({
      styles: { default: { document: { run: { font: 'Calibri', size: 22 } } } },
      numbering: {
        config: [
          {
            reference: 'n',
            levels: [
              {
                level: 0,
                format: d.LevelFormat.DECIMAL,
                text: '%1.',
                alignment: d.AlignmentType.START,
                style: { paragraph: { indent: { left: 720, hanging: 360 } } },
              },
            ],
          },
        ],
      },
      sections: [{ children }],
    }),
  );
}
export async function slides(
  pages: { width: number; height: number; image?: string; lines?: Line[] }[],
): Promise<Blob> {
  const { default: Pptx } = await import('pptxgenjs');
  const p = new Pptx();
  const W = pages[0].width / 72,
    H = pages[0].height / 72;
  p.defineLayout({ name: 'pdf', width: W, height: H });
  p.layout = 'pdf';
  for (const pg of pages) {
    const s = p.addSlide(),
      k = Math.min(W / (pg.width / 72), H / (pg.height / 72));
    if (pg.image) {
      const w = (pg.width / 72) * k,
        h = (pg.height / 72) * k;
      s.addImage({ data: pg.image, x: (W - w) / 2, y: (H - h) / 2, w, h });
    }
    for (const l of pg.lines ?? [])
      s.addText(
        l.runs.map((r) => ({
          text: r.text.replace(/\t/g, '   '),
          options: { bold: r.bold, italic: r.italic },
        })),
        {
          x: (l.x / 72) * k,
          y: ((pg.height - l.y - l.size) / 72) * k,
          w: Math.max(0.4, ((l.right - l.x) / 72) * k * 1.12),
          h: ((l.size * 1.3) / 72) * k,
          fontSize: Math.max(1, Math.round(l.size * k)),
          margin: 0,
          wrap: false,
          valign: 'top',
        },
      );
  }
  return (await p.write({ outputType: 'blob' })) as Blob;
}
