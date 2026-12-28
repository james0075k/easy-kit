import { afterEach, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { readConfig } from '../src/config.js';

let app: Awaited<ReturnType<typeof buildApp>>;
const start = async (env: Record<string, string> = {}) => {
  app = await buildApp(readConfig({ NODE_ENV: 'test', RATE_LIMIT_PER_MINUTE: '1000', ...env }));
};
const post = async (url: string, payload: object = {}) => {
  const r = await app.inject({ method: 'POST', url: `/v1/pair${url}`, payload });
  return { ...r.json(), status: r.statusCode } as {
    status: number;
    code: string;
    token: string;
    data?: string;
    message?: string;
  };
};
afterEach(() => app.close());

it('hands one note each way and then forgets both', async () => {
  await start();
  const { code, token } = await post('');
  const first = post('/wait', { code, token });
  const guest = await post('/join', { code, offer: 'hello' });
  expect((await first).data).toBe('hello');
  const second = post('/wait', { code, token: guest.token });
  expect((await post('/answer', { code, token, answer: 'hi' })).status).toBe(200);
  expect((await second).data).toBe('hi');
  expect(await post('/wait', { code, token })).toMatchObject({ gone: true });
});
it('lets only one phone use a code', async () => {
  await start();
  const { code } = await post('');
  expect((await post('/join', { code, offer: 'a' })).status).toBe(200);
  const r = await post('/join', { code, offer: 'b' });
  expect(r.status).toBe(409);
  expect(r.message).toMatch(/already been used/);
});
it('refuses an expired code and tells the computer', async () => {
  await start({ PAIR_SECONDS: '0.2' });
  const { code, token } = await post('');
  expect(await post('/wait', { code, token })).toMatchObject({ gone: true });
  const r = await post('/join', { code, offer: 'a' });
  expect(r.status).toBe(404);
  expect(r.message).toMatch(/expired/);
});
it('gives a stranger nothing', async () => {
  await start();
  const { code, token } = await post('');
  await post('/join', { code, offer: 'a' });
  const other = 'x'.repeat(22);
  expect(await post('/wait', { code, token: other })).toEqual({ status: 200, gone: true });
  expect((await post('/answer', { code, token: other, answer: 'b' })).status).toBe(404);
  await post('/close', { code, token: other });
  expect((await post('/wait', { code, token })).data).toBe('a');
  await post('/close', { code, token });
  expect(await post('/wait', { code, token })).toMatchObject({ gone: true });
});
it('refuses notes that are too long or malformed', async () => {
  await start();
  const { code } = await post('');
  expect((await post('/join', { code, offer: 'a'.repeat(24_001) })).status).toBe(400);
  expect((await post('/join', { code, offer: '<script>' })).status).toBe(400);
  expect((await post('/join', { code: 'short', offer: 'a' })).status).toBe(400);
});
it('limits how many codes one address can make', async () => {
  await start();
  for (let i = 0; i < 10; i++) expect((await post('')).status).toBe(200);
  expect((await post('')).status).toBe(429);
});
