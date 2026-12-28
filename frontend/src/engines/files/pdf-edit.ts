import type { PDFDocument, PDFPage } from '@cantoo/pdf-lib';
import { UserError } from '../options.ts';
import {
  copyPages,
  drawPage,
  embedPicture,
  hexRgb,
  imageStamp,
  lib,
  load,
  placer,
  save,
  sweep,
  textStamp,
  toBlob,
  view,
} from './pdf-core.ts';

export type ObjType =
  | 'text'
  | 'image'
  | 'highlight'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'draw'
  | 'redact'
  | 'crop'
  | 'field'
  | 'tick';
/** Positions are in PDF points from the top left corner, as the page is seen on screen. */
export interface Obj {
  id: number;
  page: number;
  type: ObjType;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  size?: number;
  text?: string;
  src?: string;
  name?: string;
  width?: number;
  points?: [number, number][];
}
export interface Field {
  name: string;
  kind: 'text' | 'check' | 'choice';
  value: string | boolean;
  choices?: string[];
}
export interface Extra {
  fields: Field[];
  flat: boolean;
  all: boolean;
}
interface Editor {
  tools: (ObjType | 'select')[];
  color?: string;
  sign?: boolean;
  form?: boolean;
  /** Shows the search panel. */
  find?: boolean;
  help: string;
  action: string;
  suffix: string;
  run: (file: File, objs: Obj[], x: Extra) => Promise<Blob>;
}

export async function paint(doc: PDFDocument, page: PDFPage, o: Obj) {
  const { rgb, degrees } = await lib(),
    p = placer(page),
    H = p.height,
    c = rgb(...hexRgb(o.color)),
    box = { ...p.at(o.x, H - o.y - o.h), width: o.w, height: o.h, rotate: degrees(p.angle) };
  switch (o.type) {
    case 'text': {
      const s = await textStamp(doc, o.text!, { size: o.size!, color: o.color });
      s.draw(page, o.x, H - o.y - s.height);
      break;
    }
    case 'image': {
      const img = await embedPicture(doc, await (await fetch(o.src!)).blob());
      (await imageStamp(doc, img, o.w, o.h)).draw(page, o.x, H - o.y - o.h);
      break;
    }
    case 'highlight':
      page.drawRectangle({ ...box, color: c, opacity: 0.4 });
      break;
    case 'rect':
      page.drawRectangle({ ...box, borderColor: c, borderWidth: 2 });
      break;
    case 'ellipse':
      page.drawEllipse({
        ...p.at(o.x + o.w / 2, H - o.y - o.h / 2),
        xScale: o.w / 2,
        yScale: o.h / 2,
        rotate: degrees(p.angle),
        borderColor: c,
        borderWidth: 2,
      });
      break;
    case 'line':
    case 'draw': {
      const { LineCapStyle } = await lib(),
        pts = o.points!;
      for (let i = 1; i < pts.length; i++)
        page.drawLine({
          start: p.at(pts[i - 1][0], H - pts[i - 1][1]),
          end: p.at(pts[i][0], H - pts[i][1]),
          thickness: o.width ?? 2,
          color: c,
          lineCap: LineCapStyle.Round,
        });
    }
  }
}
const edit = async (file: File, objs: Obj[]) => {
  if (!objs.length) throw new UserError('Add something to the page first.');
  const doc = await load(file),
    pages = doc.getPages();
  for (const o of objs) await paint(doc, pages[o.page], o);
  return save(doc);
};

/**
 * Redacted pages are redrawn as pictures with the black boxes burned in, so nothing is left underneath.
 * The other pages are copied to a new file, and links or form fields that could carry the old page along are cut.
 */
export async function redact(file: File, objs: Obj[]): Promise<Blob> {
  if (!objs.length) throw new UserError('Find something, or draw a black box, first.');
  const { PDFArray, PDFDict, PDFName } = await lib(),
    src = await load(file),
    seen = await view(file),
    n = src.getPageCount(),
    hit = new Set(objs.map((o) => o.page));
  try {
    const keep = Array.from({ length: n }, (_, i) => i).filter((i) => !hit.has(i));
    const out = await copyPages([{ doc: src, pages: keep }]);
    for (const page of out.getPages()) {
      for (const k of ['AA', 'B', 'PieceInfo', 'StructParents']) page.node.delete(PDFName.of(k));
      const notes = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
      for (const a of notes?.asArray() ?? []) {
        const d = out.context.lookup(a);
        if (d instanceof PDFDict) {
          for (const k of ['Parent', 'P', 'Dest', 'Popup', 'AA']) d.delete(PDFName.of(k));
          const act = d.lookup(PDFName.of('A'));
          if (act instanceof PDFDict && act.lookup(PDFName.of('S')) !== PDFName.of('URI'))
            d.delete(PDFName.of('A'));
        }
      }
    }
    for (const i of [...hit].sort((a, b) => a - b)) {
      const p = await seen.getPage(i + 1),
        vp = p.getViewport({ scale: 1 }),
        c = await drawPage(p, 200 / 72),
        k = c.width / vp.width,
        g = c.getContext('2d')!;
      g.fillStyle = '#000';
      for (const o of objs.filter((x) => x.page === i)) {
        const x = Math.floor(o.x * k),
          y = Math.floor(o.y * k);
        g.fillRect(x, y, Math.ceil((o.x + o.w) * k) - x, Math.ceil((o.y + o.h) * k) - y);
      }
      const img = await out.embedJpg(await (await toBlob(c, 'image/jpeg', 0.9)).arrayBuffer());
      c.width = 0;
      out
        .insertPage(i, [vp.width, vp.height])
        .drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
    }
    await out.flush();
    await sweep(out);
    return save(out);
  } finally {
    void seen.loadingTask.destroy();
  }
}
export async function readFields(file: File): Promise<Field[]> {
  const L = await lib(),
    doc = await load(file);
  return doc
    .getForm()
    .getFields()
    .flatMap((f): Field[] => {
      const name = f.getName();
      if (f instanceof L.PDFTextField) return [{ name, kind: 'text', value: f.getText() ?? '' }];
      if (f instanceof L.PDFCheckBox) return [{ name, kind: 'check', value: f.isChecked() }];
      if (f instanceof L.PDFDropdown || f instanceof L.PDFOptionList)
        return [{ name, kind: 'choice', value: f.getSelected()[0] ?? '', choices: f.getOptions() }];
      if (f instanceof L.PDFRadioGroup)
        return [{ name, kind: 'choice', value: f.getSelected() ?? '', choices: f.getOptions() }];
      return [];
    });
}
async function forms(file: File, objs: Obj[], x: Extra): Promise<Blob> {
  const L = await lib(),
    doc = await load(file),
    form = doc.getForm(),
    pages = doc.getPages();
  const latin = (s: string) => {
    if (/[^\n\r\x20-\x7e\u00a0-\u00ff€‘’“”•–—…™]/.test(s))
      throw new UserError(
        'Form fields only take Latin letters here. For other scripts, use Edit PDF and place the text on the page.',
      );
    return s;
  };
  for (const v of x.fields) {
    const f = form.getField(v.name);
    if (f instanceof L.PDFTextField) f.setText(latin(String(v.value)) || undefined);
    else if (f instanceof L.PDFCheckBox) {
      if (v.value) f.check();
      else f.uncheck();
    } else if (f instanceof L.PDFDropdown || f instanceof L.PDFOptionList || f instanceof L.PDFRadioGroup) {
      if (v.value) f.select(String(v.value));
      else f.clear();
    }
  }
  const taken = new Set(form.getFields().map((f) => f.getName()));
  for (const o of objs) {
    const page = pages[o.page],
      p = placer(page),
      name = o.name!.trim().replace(/\./g, '_');
    if (!name || taken.has(name)) throw new UserError(`Each field needs its own name. Change “${o.name}”.`);
    taken.add(name);
    const side = p.angle % 180 !== 0,
      a = p.at(o.x, p.height - o.y - o.h),
      b = p.at(o.x + o.w, p.height - o.y);
    const at = {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      width: side ? o.h : o.w,
      height: side ? o.w : o.h,
      borderWidth: 1,
      borderColor: L.rgb(0.35, 0.45, 0.42),
    };
    if (o.type === 'tick') form.createCheckBox(name).addToPage(page, at);
    else {
      const t = form.createTextField(name);
      t.addToPage(page, { ...at, backgroundColor: L.rgb(1, 1, 1) });
      t.setFontSize(Math.min(12, Math.max(6, o.h * 0.6)));
      if (o.h > 40) t.enableMultiline();
    }
  }
  form.updateFieldAppearances();
  if (x.flat) form.flatten();
  return save(doc);
}
async function crop(file: File, objs: Obj[], x: Extra): Promise<Blob> {
  const boxes = objs.filter((o) => o.type === 'crop');
  if (!boxes.length) throw new UserError('Draw a box around the part you want to keep.');
  const doc = await load(file);
  doc.getPages().forEach((page, i) => {
    const o = x.all ? boxes[0] : boxes.find((b) => b.page === i);
    if (!o) return;
    const p = placer(page),
      l = Math.max(0, o.x),
      r = Math.min(p.width, o.x + o.w),
      t = Math.max(0, o.y),
      b = Math.min(p.height, o.y + o.h);
    if (r - l < 4 || b - t < 4) return;
    const m = p.at(l, p.height - b),
      q = p.at(r, p.height - t),
      box = [Math.min(m.x, q.x), Math.min(m.y, q.y), Math.abs(q.x - m.x), Math.abs(q.y - m.y)] as const;
    page.setCropBox(...box);
    page.setMediaBox(...box);
    page.setTrimBox(...box);
    page.setBleedBox(...box);
    page.setArtBox(...box);
  });
  return save(doc);
}
export const editors: Record<string, Editor> = {
  'edit-pdf': {
    tools: ['text', 'select', 'image', 'highlight', 'draw', 'line', 'rect', 'ellipse'],
    color: '#14342c',
    help: 'Choose a tool, then click or drag on the page. Choose Move to change something you added.',
    action: 'Save PDF',
    suffix: 'edited',
    run: edit,
  },
  'sign-pdf': {
    tools: ['select', 'text'],
    color: '#12306b',
    sign: true,
    help: 'Drag your signature into place and pull its corner to resize it. Use Text to add a name or date.',
    action: 'Save signed PDF',
    suffix: 'signed',
    run: edit,
  },
  'redact-pdf': {
    tools: ['redact', 'select'],
    find: true,
    help: 'You can also drag a box over anything on the page. Check each page before you save.',
    action: 'Remove for good',
    suffix: 'redacted',
    run: redact,
  },
  'crop-pdf': {
    tools: ['crop'],
    help: 'Drag a box around the part you want to keep.',
    action: 'Crop PDF',
    suffix: 'cropped',
    run: crop,
  },
  'pdf-forms': {
    tools: ['select', 'field', 'tick'],
    form: true,
    help: 'Fill in the fields listed below. To add new ones, choose Text field and drag on the page, or choose Checkbox and click.',
    action: 'Save PDF',
    suffix: 'form',
    run: forms,
  },
};
