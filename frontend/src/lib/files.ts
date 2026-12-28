export interface Output {
  name: string;
  blob: Blob;
}
export const baseName = (n: string) => n.replace(/\.[^.]+$/, '') || 'file';
export function formatBytes(n: number) {
  if (n < 1000) return `${n} B`;
  const u = ['kB', 'MB', 'GB'];
  let i = -1;
  do {
    n /= 1000;
    i++;
  } while (n >= 1000 && i < 2);
  return `${n.toFixed(n < 10 ? 1 : 0)} ${u[i]}`;
}
export function download({ name, blob }: Output) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
export async function zip(files: Output[], name: string): Promise<Output> {
  const { zip: make } = await import('fflate');
  const used = new Set<string>();
  const input: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (const f of files) {
    let n = f.name;
    for (let i = 2; used.has(n); i++) n = f.name.replace(/(\.[^.]+)?$/, ` (${i})$1`);
    used.add(n);
    input[n] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }];
  }
  const data = await new Promise<Uint8Array>((ok, no) => make(input, (e, d) => (e ? no(e) : ok(d))));
  return { name, blob: new Blob([data as BlobPart], { type: 'application/zip' }) };
}
export type Kind = 'pdf' | 'image' | 'word' | 'excel' | 'powerpoint' | 'ico' | 'subtitle' | 'heic';
const pictures = /\.(jpe?g|png|webp|gif|bmp|avif|hei[cf]|svg|tiff?)$/i;
export function kind(name: string, type = ''): Kind | null {
  const e = name.split('.').pop()!.toLowerCase();
  if (e === 'pdf' || e === 'ico') return e;
  if (/^hei[cf]$/.test(e)) return 'heic';
  if (/^(docx?|odt|rtf)$/.test(e)) return 'word';
  if (/^(xlsx?|ods)$/.test(e)) return 'excel';
  if (/^(pptx?|odp)$/.test(e)) return 'powerpoint';
  if (/^(srt|vtt)$/.test(e)) return 'subtitle';
  return type.startsWith('image/') || pictures.test(name) ? 'image' : null;
}
/** Checks a file against an `accept` list. Drops skip the browser's own check. */
export const fits = (f: File, accept: string) =>
  accept.split(',').some((a) => {
    a = a.trim().toLowerCase();
    if (a.startsWith('.')) return f.name.toLowerCase().endsWith(a);
    if (a === 'image/*') return f.type.startsWith('image/') || pictures.test(f.name);
    return f.type === a;
  });
/** "JPG, PNG and GIF", from an `accept` list. */
export function formats(accept: string) {
  const all = accept.split(',').map((a) => a.trim());
  if (all.includes('image/*')) return 'pictures';
  const ends = all.filter((a) => a.startsWith('.')),
    names = (ends.length ? ends : all).map((a) =>
      a
        .replace(/^\.|^.*\//, '')
        .replace('jpeg', 'jpg')
        .toUpperCase(),
    );
  return `${names.join(', ').replace(/, (?=[^,]*$)/, ' and ')} files`;
}
/** Holds files on the way from one page to the next. They stay in the browser's memory. */
let waiting: { files: File[]; at: number } = { files: [], at: 0 };
export const handOver = (files: File[]) => {
  waiting = { files, at: Date.now() };
};
/** Files that nobody collected are forgotten, so they can't turn up in another tool later. */
export const takeOver = () => {
  const { files, at } = waiting;
  waiting = { files: [], at: 0 };
  return Date.now() - at < 30_000 ? files : [];
};
