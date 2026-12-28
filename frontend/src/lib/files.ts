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
/** Holds a file dropped on the home page until the chosen tool opens. */
let waiting: File[] = [];
export const handOver = (f: File[]) => {
  waiting = f;
};
export const takeOver = () => {
  const f = waiting;
  waiting = [];
  return f;
};
