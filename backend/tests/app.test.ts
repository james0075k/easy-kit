import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import { isPublic, parseUrl, safeFetch } from '../src/lib/safe-fetch.js';
import { Queue } from '../src/lib/jobs.js';

const config = readConfig({
  ...process.env,
  NODE_ENV: 'test',
  RATE_LIMIT_PER_MINUTE: '1000',
  ANTHROPIC_API_KEY: '',
  CHROMIUM_SANDBOX: process.env.CHROMIUM_SANDBOX ?? 'false',
});
let app: Awaited<ReturnType<typeof buildApp>>,
  site: Server,
  base = '',
  dir = '';
const hits: string[] = [];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ck-test-'));
  app = await buildApp(config);
  site = createServer((req, res) => {
    hits.push(req.url!);
    if (req.url === '/moved') return res.writeHead(301, { location: '/' }).end();
    if (req.url === '/style.css')
      return res.writeHead(200, { 'content-type': 'text/css' }).end('h1{color:red}');
    if (req.url === '/file') return res.writeHead(200, { 'content-type': 'application/zip' }).end('PK');
    res
      .writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' })
      .end(
        gzipSync(
          '<!doctype html><html lang="en"><head><title>A good test page title</title><link rel="stylesheet" href="/style.css"></head><body><h1>Hello from the page</h1><img src="/missing.png"></body></html>',
        ),
      );
  });
  await new Promise<void>((r) => site.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await app.close();
  site.close();
  rmSync(dir, { recursive: true, force: true });
});

function upload(url: string, name: string, data: Buffer, fields: Record<string, string> = {}) {
  const b = 'x-test-boundary';
  const payload = Buffer.concat([
    ...Object.entries(fields).map(([k, v]) =>
      Buffer.from(`--${b}\r\ncontent-disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`),
    ),
    Buffer.from(
      `--${b}\r\ncontent-disposition: form-data; name="file"; filename="${name}"\r\ncontent-type: application/octet-stream\r\n\r\n`,
    ),
    data,
    Buffer.from(`\r\n--${b}--\r\n`),
  ]);
  return app.inject({
    method: 'POST',
    url,
    payload,
    headers: { 'content-type': `multipart/form-data; boundary=${b}` },
  });
}
const textOf = (pdf: Buffer) => {
  const f = join(dir, `${Math.random()}.pdf`);
  writeFileSync(f, pdf);
  return execFileSync('gs', [
    '-q',
    '-dBATCH',
    '-dNOPAUSE',
    '-sDEVICE=txtwrite',
    '-sOutputFile=-',
    f,
  ]).toString();
};
const rtf = (body: string) => Buffer.from(`{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\f0\\fs40 ${body}\\par}`);

describe('address safety', () => {
  it.each([
    '127.0.0.1',
    '10.0.0.5',
    '192.168.1.1',
    '169.254.169.254',
    '::1',
    '::ffff:127.0.0.1',
    'fd00::1',
    '0.0.0.0',
    '100.64.0.1',
    '64:ff9b::7f00:1',
  ])('blocks %s', (ip) => expect(isPublic(ip)).toBe(false));
  it('allows public addresses', () => expect(isPublic('8.8.8.8') && isPublic('2606:4700::1111')).toBe(true));
  it.each([
    'http://localhost',
    'http://2130706433/',
    'http://0x7f.1/',
    'http://[::1]/',
    'file:///etc/passwd',
    'http://a:b@example.com',
    'https://example.com:22',
    'http://db.internal',
  ])('refuses %s', (u) => expect(() => parseUrl(u)).toThrow());
  it('refuses a public name that points to a private address', async () => {
    await expect(safeFetch('http://localtest.me')).rejects.toThrow(/private network|does not exist/);
  });
});

describe('documents', () => {
  let pdf: Buffer;
  it('converts an Office document', async () => {
    const r = await upload('/v1/convert/office-to-pdf', 'a.rtf', rtf('Quarterly tea report'));
    expect(r.statusCode, r.body.slice(0, 200)).toBe(200);
    pdf = r.rawPayload;
    expect(textOf(pdf)).toContain('Quarterly tea report');
  });
  it('does not load remote content in documents', async () => {
    hits.length = 0;
    const html = `{\\field{\\*\\fldinst INCLUDEPICTURE "${base}/spy.png" \\\\d}}hello`;
    expect((await upload('/v1/convert/office-to-pdf', 'a.rtf', rtf(html))).statusCode).toBe(200);
    expect(hits).toEqual([]);
  });
  it('repairs a cut-off PDF', async () => {
    const r = await upload('/v1/pdf/repair', 'a.pdf', pdf.subarray(0, pdf.lastIndexOf('xref')));
    expect(r.statusCode).toBe(200);
    expect(textOf(r.rawPayload)).toContain('tea report');
  });
  it('reads the text of a scan', async () => {
    const [a, b] = [join(dir, 's.pdf'), join(dir, 'scan.pdf')];
    writeFileSync(a, pdf);
    execFileSync('gs', [
      '-q',
      '-dBATCH',
      '-dNOPAUSE',
      '-sDEVICE=pdfimage24',
      '-r200',
      `-sOutputFile=${b}`,
      a,
    ]);
    expect(textOf(readFileSync(b)).trim()).toBe('');
    const r = await upload('/v1/pdf/ocr', 'scan.pdf', readFileSync(b), { lang: 'eng' });
    expect(r.statusCode, r.body.slice(0, 200)).toBe(200);
    expect(textOf(r.rawPayload)).toMatch(/Quarterly\s+tea\s+report/);
  });
  it('makes PDF/A', async () => {
    const r = await upload('/v1/pdf/pdfa', 'a.pdf', pdf);
    expect(r.statusCode).toBe(200);
    expect(r.rawPayload.toString('latin1')).toMatch(/pdfaid:part(>|=")2/);
  });
  it('prints a web page with its styles', async () => {
    hits.length = 0;
    const r = await app.inject({ method: 'POST', url: '/v1/convert/html-to-pdf', payload: { url: base } });
    expect(r.statusCode, r.body.slice(0, 200)).toBe(200);
    expect(textOf(r.rawPayload)).toContain('Hello from the page');
    expect(hits).toContain('/style.css');
  });
  it('refuses fake and empty files', async () => {
    expect(
      (await upload('/v1/convert/office-to-pdf', 'a.docx', Buffer.from('not a real document'))).statusCode,
    ).toBe(415);
    expect((await upload('/v1/pdf/ocr', 'a.exe', pdf)).statusCode).toBe(415);
    expect((await upload('/v1/pdf/repair', 'a.pdf', Buffer.from('nothing here at all'))).statusCode).toBe(
      422,
    );
    expect(
      (await upload('/v1/pdf/repair', 'a.pdf', Buffer.from('%PDF-1.4\n1 0 obj\n<</Type/Catalog>>\nendobj\n')))
        .statusCode,
    ).toBe(422);
  });
});

describe('websites', () => {
  const get = (path: string, url: string) => app.inject({ url: `${path}?url=${encodeURIComponent(url)}` });
  it('reports status, size and redirects', async () => {
    const r = (await get('/v1/web/inspect', `${base}/moved`)).json();
    expect(r).toMatchObject({ status: 200, encoding: 'gzip' });
    expect(r.redirects).toHaveLength(1);
    expect(r.bytes).toBeGreaterThan(r.wireBytes);
  });
  it('scores fifteen SEO checks', async () => {
    const r = (await get('/v1/web/seo', base)).json();
    expect(r.checks).toHaveLength(15);
    expect(r.score).toBeGreaterThan(0);
    expect(r.checks.find((c: { name: string }) => c.name === 'Title').ok).toBe(true);
  });
  it('pings five times', async () => expect((await get('/v1/web/ping', base)).json().times).toHaveLength(5));
  it('returns source, but not files', async () => {
    expect((await get('/v1/web/source', base)).json().source).toContain('<h1>');
    expect((await get('/v1/web/source', `${base}/file`)).statusCode).toBe(422);
  });
  it('explains a site that is down', async () => {
    const r = await get('/v1/web/inspect', 'http://127.0.0.1:1');
    expect(r.statusCode).toBe(422);
    expect(r.json().message).toContain('did not accept');
  });
  it('refuses private IP lookups', async () =>
    expect((await app.inject('/v1/ip/lookup?ip=10.0.0.1')).statusCode).toBe(400));
});

describe('service', () => {
  it('is healthy and says when AI is off', async () => {
    expect((await app.inject('/health')).json()).toEqual({ ok: true, ai: false });
    const r = await app.inject({
      method: 'POST',
      url: '/v1/ai/summarize',
      payload: { text: 'Tea is a drink made from leaves. It is popular in many countries.' },
    });
    expect(r.statusCode).toBe(503);
  });
  it('explains bad input', async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/v1/ai/translate',
      payload: { text: '', language: 'Nepali' },
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().message).toBe('Add some text first.');
  });
  it('only answers known websites across origins', async () => {
    expect(
      (await app.inject({ url: '/health', headers: { origin: 'https://evil.example' } })).headers[
        'access-control-allow-origin'
      ],
    ).toBeUndefined();
    expect(
      (await app.inject({ url: '/health', headers: { origin: 'http://localhost:3000' } })).headers[
        'access-control-allow-origin'
      ],
    ).toBe('http://localhost:3000');
  });
  it('limits how many jobs run at once', async () => {
    const q = new Queue(2);
    let now = 0,
      peak = 0;
    await Promise.all(
      Array.from({ length: 8 }, () =>
        q.run(async () => {
          peak = Math.max(peak, ++now);
          await new Promise((r) => setTimeout(r, 5));
          now--;
        }),
      ),
    );
    expect(peak).toBe(2);
  });
});
