import { lookup } from 'node:dns';
import { isIP } from 'node:net';
import { promisify } from 'node:util';
import { brotliDecompress, gunzip, inflate, zstdDecompress } from 'node:zlib';
import ipaddr from 'ipaddr.js';
import { Agent, request, type Dispatcher } from 'undici';
import { AppError } from './errors.js';

/** True only for addresses on the public internet. */
export function isPublic(ip: string): boolean {
  try {
    return ipaddr.process(ip).range() === 'unicast';
  } catch {
    return false;
  }
}
const notAllowed = () =>
  new AppError('That address is on a private network, so we cannot open it.', 400, 'private_address');

export function parseUrl(raw: string, allowPrivate = false): URL {
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    throw new AppError('Enter a full web address, such as https://example.com.');
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:')
    throw new AppError('Only http and https addresses work here.');
  if (allowPrivate) return u;
  if (u.username || u.password) throw new AppError('Remove the user name and password from the address.');
  if (u.port) throw new AppError('Addresses with a port number are not supported.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (
    isIP(host)
      ? !isPublic(host)
      : !host.includes('.') || /\.(local|internal|localhost|home|lan)\.?$/i.test(host)
  )
    throw notAllowed();
  return u;
}
/**
 * The check happens inside the connection's own DNS lookup, and the checked address is the one that is used.
 * A name that changes its answer between the check and the connection cannot slip through.
 */
const guarded = new Agent({
  connect: {
    timeout: 8000,
    lookup: (host, options, done) =>
      lookup(host, { ...options, all: true }, (err, list) => {
        if (err) return done(err, '', 0);
        if (!list.length || !list.every((a) => isPublic(a.address))) return done(notAllowed(), '', 0);
        if ((options as { all?: boolean }).all)
          (done as unknown as (e: null, a: typeof list) => void)(null, list);
        else done(null, list[0].address, list[0].family);
      }),
  },
  bodyTimeout: 15_000,
  headersTimeout: 15_000,
  maxRedirections: 0,
} as Agent.Options);
const open = new Agent({ bodyTimeout: 15_000, headersTimeout: 15_000 });

const unpack: Record<string, (b: Buffer, o: { maxOutputLength: number }) => Promise<Buffer>> = {
  gzip: promisify(gunzip),
  'x-gzip': promisify(gunzip),
  br: promisify(brotliDecompress),
  deflate: promisify(inflate),
  zstd: promisify(zstdDecompress),
};

export interface Fetched {
  url: string;
  status: number;
  headers: Record<string, string>;
  body: Buffer;
  wireBytes: number;
  redirects: { from: string; status: number }[];
  firstByteMs: number;
  totalMs: number;
}
export interface FetchOptions {
  method?: 'GET' | 'HEAD';
  maxBytes?: number;
  allowPrivate?: boolean;
  headers?: Record<string, string>;
  follow?: boolean;
}

export async function safeFetch(
  raw: string,
  {
    method = 'GET',
    maxBytes = 8_000_000,
    allowPrivate = false,
    headers = {},
    follow = true,
  }: FetchOptions = {},
): Promise<Fetched> {
  let url = parseUrl(raw, allowPrivate);
  const redirects: Fetched['redirects'] = [],
    start = performance.now();
  for (;;) {
    let res: Dispatcher.ResponseData;
    try {
      res = await request(url, {
        method,
        dispatcher: allowPrivate ? open : guarded,
        headers: {
          'user-agent': 'Mozilla/5.0 (compatible; SiteToolsBot/1.0)',
          accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
          'accept-encoding': 'gzip, br, deflate',
          ...headers,
        },
      });
    } catch (e) {
      if (e instanceof AppError) throw e;
      const err = e as NodeJS.ErrnoException & { cause?: unknown };
      if (err.cause instanceof AppError) throw err.cause;
      const why = /ENOTFOUND|EAI_AGAIN/.test(err.code ?? '')
        ? 'That website name does not exist.'
        : /TIMEOUT|TIMEDOUT/.test(err.code ?? '')
          ? 'The website took too long to answer.'
          : /CERT|SSL|TLS/i.test(`${err.code} ${err.message}`)
            ? 'The website has a problem with its security certificate.'
            : 'The website did not accept the connection.';
      throw new AppError(why, 422, 'unreachable');
    }
    const firstByteMs = performance.now() - start,
      location = res.headers.location;
    if (follow && res.statusCode >= 300 && res.statusCode < 400 && typeof location === 'string') {
      await res.body.dump().catch(() => {});
      redirects.push({ from: url.href, status: res.statusCode });
      if (redirects.length > 8) throw new AppError('The website redirects too many times.', 422, 'redirects');
      url = parseUrl(new URL(location, url).href, allowPrivate);
      continue;
    }
    const chunks: Buffer[] = [];
    let wireBytes = 0;
    try {
      for await (const c of res.body) {
        wireBytes += c.length;
        if (wireBytes > maxBytes) {
          res.body.destroy();
          throw new AppError(`That page is larger than ${Math.round(maxBytes / 1e6)} MB.`, 422, 'too_large');
        }
        chunks.push(c);
      }
    } catch (e) {
      if (e instanceof AppError) throw e;
      throw new AppError('The website stopped sending the page part-way.', 422, 'unreachable');
    }
    const totalMs = performance.now() - start;
    const h = Object.fromEntries(
      Object.entries(res.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : (v ?? '')]),
    );
    let body: Buffer = Buffer.concat(chunks);
    const enc = h['content-encoding']?.trim().toLowerCase();
    if (enc && unpack[enc] && body.length) {
      try {
        body = await unpack[enc](body, { maxOutputLength: maxBytes * 5 });
      } catch {
        throw new AppError('The page could not be unpacked.', 422, 'bad_encoding');
      }
    }
    return {
      url: url.href,
      status: res.statusCode,
      headers: h,
      body,
      wireBytes,
      redirects,
      firstByteMs,
      totalMs,
    };
  }
}
