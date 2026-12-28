import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Config } from '../config.js';
import { AppError } from '../lib/errors.js';

/**
 * Introduces a phone to a computer, so that photos can go straight from one to the other.
 * Each side leaves one sealed note for the other. The key is in the QR code and never reaches this server.
 * Notes are kept in memory only. They are gone when both are delivered, or after ten minutes.
 */
interface Room {
  host: string;
  guest?: string;
  offer?: string;
  answer?: string;
  ends: number;
  /** Requests waiting for a note, one for each side. */
  waiting: Map<string, () => void>;
}
const id = () => randomBytes(16).toString('base64url');
const secret = z.string().regex(/^[\w-]{22}$/, 'This code is not complete. Scan it again.');
const note = z
  .string()
  .regex(/^[\w-]+$/)
  .max(24_000);
const member = z.object({ code: secret, token: secret });
const maxRooms = 5000;

export async function pairRoutes(app: FastifyInstance, { config }: { config: Config }) {
  const rooms = new Map<string, Room>(),
    life = config.PAIR_SECONDS * 1000;
  const remove = (code: string) => {
    const r = rooms.get(code);
    rooms.delete(code);
    r?.waiting.forEach((wake) => wake());
  };
  const sweep = setInterval(() => {
    for (const [code, r] of rooms) if (r.ends <= Date.now()) remove(code);
  }, 5000);
  sweep.unref();
  app.addHook('preClose', async () => {
    clearInterval(sweep);
    for (const code of [...rooms.keys()]) remove(code);
  });
  const find = (code: string) => {
    const r = rooms.get(code);
    if (r && r.ends > Date.now()) return r;
    remove(code);
  };
  const limit = (max: number) => ({ config: { rateLimit: { max, timeWindow: '1 minute' } } });

  app.post('/v1/pair', limit(10), async () => {
    if (rooms.size >= maxRooms)
      throw new AppError(
        'Too many people are connecting phones right now. Try again in a minute.',
        503,
        'busy',
      );
    const code = id(),
      host = id();
    rooms.set(code, { host, ends: Date.now() + life, waiting: new Map() });
    return { code, token: host, seconds: config.PAIR_SECONDS };
  });

  app.post('/v1/pair/join', limit(20), async (req) => {
    const { code, offer } = z.object({ code: secret, offer: note }).parse(req.body);
    const r = find(code);
    if (!r)
      throw new AppError('This code has expired. Make a new one on the computer, then scan it.', 404, 'gone');
    if (r.guest)
      throw new AppError(
        'This code has already been used. Make a new one on the computer, then scan it.',
        409,
        'used',
      );
    r.guest = id();
    r.offer = offer;
    r.waiting.get('host')?.();
    return { token: r.guest };
  });

  app.post('/v1/pair/answer', limit(20), async (req) => {
    const { code, token, answer } = member.extend({ answer: note }).parse(req.body);
    const r = find(code);
    if (!r || r.host !== token || !r.guest || r.answer)
      throw new AppError('This code has expired. Make a new one.', 404, 'gone');
    r.answer = answer;
    r.waiting.get('guest')?.();
    return { ok: true };
  });

  /** Answers as soon as the other side has left its note, or after 20 seconds with nothing. */
  app.post('/v1/pair/wait', limit(30), async (req, reply) => {
    const { code, token } = member.parse(req.body);
    const r = find(code);
    const side = r?.host === token ? 'host' : r?.guest === token ? 'guest' : undefined;
    if (!r || !side) return { gone: true };
    const ready = () => (side === 'host' ? r.offer : r.answer);
    if (!ready()) {
      r.waiting.get(side)?.();
      await new Promise<void>((done) => {
        const end = () => {
          clearTimeout(timer);
          if (r.waiting.get(side) === end) r.waiting.delete(side);
          done();
        };
        const timer = setTimeout(end, Math.min(20_000, Math.max(0, r.ends - Date.now())));
        r.waiting.set(side, end);
        reply.raw.on('close', end);
      });
    }
    const data = ready();
    if (data) {
      if (side === 'guest') remove(code);
      return { data };
    }
    return find(code) === r ? {} : { gone: true };
  });

  app.post('/v1/pair/close', limit(20), async (req) => {
    const { code, token } = member.parse(req.body);
    const r = rooms.get(code);
    if (r && (r.host === token || r.guest === token)) remove(code);
    return { ok: true };
  });
}
