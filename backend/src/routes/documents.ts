import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { chromium, type Browser } from 'playwright-core';
import { z } from 'zod';
import type { Config } from '../config.js';
import { AppError } from '../lib/errors.js';
import { Queue, run, withFolder } from '../lib/jobs.js';
import { parseUrl, safeFetch } from '../lib/safe-fetch.js';
import { readUpload } from '../lib/upload.js';

const sendPdf = (reply: FastifyReply, data: Buffer) =>
  reply.type('application/pdf').header('cache-control', 'no-store').send(data);
const locked = () =>
  new AppError('This PDF is locked with a password. Open Unlock PDF first, then come back.', 422, 'locked');

/** Macros, links and remote content are switched off for every document LibreOffice opens. */
const officeSettings = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema">
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="DisableMacrosExecution" oor:op="fuse"><value>true</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="BlockUntrustedRefererLinks" oor:op="fuse"><value>true</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="DisableActiveContent" oor:op="fuse"><value>true</value></prop></item>
<item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>0</value></prop></item>
<item oor:path="/org.openoffice.Office.Calc/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>1</value></prop></item>
</oor:items>`;

export async function documentRoutes(app: FastifyInstance, { config }: { config: Config }) {
  const queue = new Queue(config.HEAVY_JOBS);
  const timeout = config.JOB_TIMEOUT_SECONDS * 1000;
  const limits = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };

  app.post('/v1/convert/office-to-pdf', limits, async (req, reply) => {
    const { data, ext } = await readUpload(req, [
      'doc',
      'docx',
      'odt',
      'rtf',
      'ppt',
      'pptx',
      'odp',
      'xls',
      'xlsx',
      'ods',
    ]);
    return sendPdf(
      reply,
      await queue.run(() =>
        withFolder(async (dir) => {
          await mkdir(join(dir, 'profile/user'), { recursive: true });
          await writeFile(join(dir, 'profile/user/registrymodifications.xcu'), officeSettings);
          await writeFile(join(dir, `input.${ext}`), data);
          const r = await run(
            'soffice',
            [
              `-env:UserInstallation=file://${dir}/profile`,
              '--headless',
              '--norestore',
              '--nolockcheck',
              '--convert-to',
              'pdf',
              '--outdir',
              dir,
              join(dir, `input.${ext}`),
            ],
            { cwd: dir, timeout },
          );
          return readFile(join(dir, 'input.pdf')).catch(() => {
            app.log.warn({ output: r.output }, 'office conversion failed');
            throw new AppError(
              'This document could not be converted. It may be damaged or locked with a password.',
              422,
              'failed',
            );
          });
        }),
      ),
    );
  });

  app.post('/v1/pdf/repair', limits, async (req, reply) => {
    const { data } = await readUpload(req, ['pdf'], false);
    return sendPdf(
      reply,
      await queue.run(() =>
        withFolder(async (dir) => {
          const [a, b, c] = ['in.pdf', 'out.pdf', 'gs.pdf'].map((n) => join(dir, n));
          await writeFile(a, data);
          const q = await run('qpdf', ['--object-streams=generate', a, b], { cwd: dir, timeout });
          if (/invalid password/.test(q.output)) throw locked();
          // qpdf returns 3 when it fixed something. It can also "succeed" with no pages, so count them.
          if (q.code === 0 || q.code === 3) {
            const n = await run('qpdf', ['--show-npages', b], { cwd: dir, timeout });
            if (parseInt(n.output) > 0) return readFile(b);
          }
          // Ghostscript writes a blank page when it finds nothing, so its messages decide.
          const g = await run(
            'gs',
            ['-q', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-sDEVICE=pdfwrite', `-sOutputFile=${c}`, a],
            { cwd: dir, timeout },
          );
          const n = await run('qpdf', ['--show-npages', c], { cwd: dir, timeout });
          if (
            !(parseInt(n.output) > 0) ||
            !/\d+ \d+ obj/.test(data.toString('latin1')) ||
            /No pages will be processed|Couldn't initialise file|page tree is corrupt|Unrecoverable error/i.test(
              g.output,
            )
          )
            throw new AppError(
              'No readable pages were left in this file, so it could not be repaired.',
              422,
              'failed',
            );
          return readFile(c);
        }),
      ),
    );
  });

  const ocr = (args: string[], failed: string) => (data: Buffer) =>
    queue.run(() =>
      withFolder(async (dir) => {
        const [a, b] = [join(dir, 'in.pdf'), join(dir, 'out.pdf')];
        await writeFile(a, data);
        const r = await run(
          'ocrmypdf',
          ['--quiet', '--jobs', '2', '--max-image-mpixels', '250', ...args, a, b],
          { cwd: dir, timeout, env: { OMP_THREAD_LIMIT: '1' } },
        );
        if (r.code === 8) throw locked();
        if (r.code === 3 && /language/i.test(r.output))
          throw new AppError('That language is not installed on the server yet.', 503, 'not_installed');
        return readFile(b).catch(() => {
          app.log.warn({ code: r.code, output: r.output }, 'ocrmypdf failed');
          throw new AppError(failed, 422, 'failed');
        });
      }),
    );
  const langs = ['eng', 'nep', 'hin', 'ben', 'spa', 'fra', 'deu', 'por'];
  app.post('/v1/pdf/ocr', limits, async (req, reply) => {
    const { data, fields } = await readUpload(req, ['pdf']);
    const lang = langs.includes(fields.lang) ? fields.lang : 'eng';
    // Pages that already hold text are kept as they are.
    return sendPdf(
      reply,
      await ocr(
        ['--skip-text', '--rotate-pages', '--output-type', 'pdf', '--optimize', '1', '-l', lang],
        'The text on this file could not be read.',
      )(data),
    );
  });
  app.post('/v1/pdf/pdfa', limits, async (req, reply) => {
    const { data } = await readUpload(req, ['pdf']);
    return sendPdf(
      reply,
      await ocr(
        ['--skip-text', '--tesseract-timeout', '0', '--output-type', 'pdfa-2', '--optimize', '0'],
        'This file could not be converted to PDF/A.',
      )(data),
    );
  });

  let browser: Promise<Browser> | null = null;
  const getBrowser = () =>
    (browser ??= chromium
      .launch({
        executablePath: config.CHROMIUM_PATH,
        chromiumSandbox: config.CHROMIUM_SANDBOX,
        // The browser itself has no network. Every request is answered through safeFetch below.
        args: [
          '--proxy-server=http://127.0.0.1:9',
          '--proxy-bypass-list=<-loopback>',
          '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
          '--disable-dev-shm-usage',
        ],
      })
      .then(
        (b) => {
          b.on('disconnected', () => {
            browser = null;
          });
          return b;
        },
        (e) => {
          browser = null;
          app.log.error(e);
          throw new AppError(
            'This tool is switched off because the browser could not start on the server.',
            503,
            'not_installed',
          );
        },
      ));
  app.addHook('onClose', async () => {
    await (await browser?.catch(() => null))?.close();
  });

  const page = z.object({
    url: z.string().min(3).max(2000),
    paper: z.enum(['A4', 'Letter']).default('A4'),
    landscape: z.boolean().default(false),
    background: z.boolean().default(true),
  });
  app.post('/v1/convert/html-to-pdf', limits, async (req, reply) => {
    const o = page.parse(req.body),
      allowPrivate = config.NODE_ENV === 'test';
    const url = parseUrl(o.url, allowPrivate).href;
    return sendPdf(
      reply,
      await queue.run(async () => {
        const context = await (
          await getBrowser()
        ).newContext({
          viewport: { width: 1280, height: 900 },
          serviceWorkers: 'block',
          acceptDownloads: false,
        });
        try {
          let bytes = 0,
            count = 0,
            failure: unknown = null;
          await context.route('**/*', async (route) => {
            const r = route.request();
            if (r.method() !== 'GET' || ++count > 300 || bytes > 40e6 || r.resourceType() === 'media')
              return route.abort();
            try {
              const f = await safeFetch(r.url(), { allowPrivate, headers: { accept: '*/*' } });
              bytes += f.body.length;
              const {
                'content-encoding': _a,
                'content-length': _b,
                'transfer-encoding': _c,
                ...headers
              } = f.headers;
              await route.fulfill({ status: f.status, headers, body: f.body });
            } catch (e) {
              if (r.isNavigationRequest() && r.frame() === p.mainFrame()) failure = e;
              await route.abort().catch(() => {});
            }
          });
          const p = await context.newPage();
          try {
            await p.goto(url, { waitUntil: 'load', timeout: 30_000 });
          } catch (e) {
            if (failure) throw failure;
            if (!/Timeout/.test((e as Error).message))
              throw new AppError('That page could not be opened.', 422, 'unreachable');
          }
          await p.waitForTimeout(500);
          return await p.pdf({
            format: o.paper,
            landscape: o.landscape,
            printBackground: o.background,
            margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' },
          });
        } finally {
          await context.close();
        }
      }),
    );
  });
}
