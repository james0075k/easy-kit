import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Config } from '../config.js';
import { AppError } from '../lib/errors.js';
import { seoChecks } from '../lib/inspect.js';
import { isPublic, safeFetch } from '../lib/safe-fetch.js';

const query = z.object({ url: z.string().min(3).max(2000) });
const text = (type = '') => /html|xml|text|json|javascript/i.test(type) || !type;

export async function webRoutes(app: FastifyInstance, { config }: { config: Config }) {
  const allowPrivate = config.NODE_ENV === 'test';
  const limits = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } };
  const get = (url: string) => safeFetch(url, { allowPrivate });
  const facts = (f: Awaited<ReturnType<typeof get>>) => ({
    url: f.url,
    status: f.status,
    redirects: f.redirects,
    firstByteMs: Math.round(f.firstByteMs),
    totalMs: Math.round(f.totalMs),
    wireBytes: f.wireBytes,
    bytes: f.body.length,
    encoding: f.headers['content-encoding'] ?? null,
    type: f.headers['content-type'] ?? null,
    server: f.headers.server ?? null,
  });

  app.get('/v1/web/inspect', limits, async (req) => facts(await get(query.parse(req.query).url)));
  app.get('/v1/web/source', limits, async (req) => {
    const f = await get(query.parse(req.query).url);
    if (!text(f.headers['content-type']))
      throw new AppError('That address is a file, not a web page.', 422, 'not_text');
    return { ...facts(f), source: f.body.toString('utf8') };
  });
  app.get('/v1/web/seo', limits, async (req) => {
    const f = await get(query.parse(req.query).url);
    if (!/html/i.test(f.headers['content-type'] ?? 'html'))
      throw new AppError('That address is a file, not a web page.', 422, 'not_text');
    return { ...facts(f), ...seoChecks(f) };
  });
  app.get('/v1/web/ping', limits, async (req) => {
    const { url } = query.parse(req.query),
      times: (number | null)[] = [];
    let final = url,
      status = 0,
      error = '';
    for (let i = 0; i < 5; i++) {
      try {
        const f = await safeFetch(final, { allowPrivate, method: 'HEAD' });
        final = f.url;
        status = f.status;
        times.push(Math.round(f.totalMs));
      } catch (e) {
        if (!(e instanceof AppError) || e.code !== 'unreachable') throw e;
        error = e.message;
        times.push(null);
        if (i === 1 && !times.some((t) => t !== null)) break;
      }
    }
    if (times.every((t) => t === null)) throw new AppError(error, 422, 'unreachable');
    return { url: final, status, times };
  });

  app.get('/v1/ip', async (req) => ({ ip: req.ip.replace(/^::ffff:/, '') }));

  interface Entity {
    roles?: string[];
    vcardArray?: [string, [string, object, string, unknown][]];
    entities?: Entity[];
  }
  app.get('/v1/ip/lookup', limits, async (req) => {
    const { ip } = z.object({ ip: z.string().trim().max(45) }).parse(req.query);
    if (!/^[\da-f.:]+$/i.test(ip) || !/[.:]/.test(ip))
      throw new AppError('Enter an IP address, such as 8.8.8.8.');
    if (!isPublic(ip))
      throw new AppError('That is a private or reserved address, so nobody on the internet owns it.');
    const f = await safeFetch(`https://rdap.org/ip/${ip}`, { headers: { accept: 'application/rdap+json' } });
    if (f.status === 404) throw new AppError('No registry has a record of that address.', 404, 'not_found');
    if (f.status !== 200)
      throw new AppError('The address registry did not answer. Try again in a minute.', 502, 'upstream');
    const d = JSON.parse(f.body.toString()) as {
      name?: string;
      handle?: string;
      country?: string;
      startAddress?: string;
      endAddress?: string;
      type?: string;
      port43?: string;
      entities?: Entity[];
    };
    const names = (role: string, list: Entity[] = []): string[] =>
      list.flatMap((e) => [
        ...(e.roles?.includes(role)
          ? (e.vcardArray?.[1] ?? []).filter((v) => v[0] === 'fn').map((v) => String(v[3]))
          : []),
        ...names(role, e.entities),
      ]);
    return {
      ip,
      network: d.name ?? null,
      owner: names('registrant', d.entities)[0] ?? null,
      abuse: names('abuse', d.entities)[0] ?? null,
      country: d.country ?? null,
      range: d.startAddress ? `${d.startAddress} – ${d.endAddress}` : null,
      handle: d.handle ?? null,
      registry: d.port43 ?? null,
    };
  });

  // One request a day per base currency is plenty: the provider updates once a day.
  const rates = new Map<string, { until: number; data: unknown }>();
  app.get('/v1/currency', limits, async (req) => {
    const { base } = z
      .object({
        base: z
          .string()
          .regex(/^[A-Z]{3}$/)
          .default('USD'),
      })
      .parse(req.query);
    const hit = rates.get(base);
    if (hit && hit.until > Date.now()) return hit.data;
    const f = await safeFetch(`https://open.er-api.com/v6/latest/${base}`);
    const d = JSON.parse(f.body.toString()) as {
      result?: string;
      rates?: Record<string, number>;
      time_last_update_unix?: number;
      time_next_update_unix?: number;
    };
    if (d.result !== 'success' || !d.rates)
      throw new AppError('Exchange rates are not available right now. Try again later.', 502, 'upstream');
    const data = {
      base,
      updated: new Date((d.time_last_update_unix ?? 0) * 1000).toISOString(),
      rates: d.rates,
    };
    if (rates.size > 200) rates.clear();
    rates.set(base, { data, until: Math.max(Date.now() + 36e5, (d.time_next_update_unix ?? 0) * 1000) });
    return data;
  });
}
