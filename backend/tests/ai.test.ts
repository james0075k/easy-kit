import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { readConfig } from '../src/config.js';

// A stand-in for the Claude API, so these tests cost nothing and need no key.
let claude: Server;
let stop = 'end_turn';
let status = 200;
const seen: { headers: Record<string, unknown>; body: Record<string, any> }[] = [];

beforeAll(async () => {
  claude = createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    seen.push({ headers: req.headers, body: JSON.parse(raw) });
    if (status !== 200)
      return res
        .writeHead(status, { 'content-type': 'application/json', 'x-should-retry': 'false' })
        .end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'bad key' } }));
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (type: string, o: object) =>
      res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...o })}\n\n`);
    send('message_start', {
      message: {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-6',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 5, output_tokens: 1 },
      },
    });
    send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    for (const text of ['Tea ', 'costs 60.'])
      send('content_block_delta', { index: 0, delta: { type: 'text_delta', text } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 4 } });
    send('message_stop', {});
    res.end();
  });
  await new Promise<void>((r) => claude.listen(0, '127.0.0.1', r));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(claude.address() as AddressInfo).port}`;
});
afterAll(() => void claude.close());

const text = 'Tea costs 60 rupees at the corner shop. Cake costs 120 rupees.';
const ask = async (env: Record<string, string>, path: string, payload: object, times = 1) => {
  const app = await buildApp(readConfig({ NODE_ENV: 'test', ANTHROPIC_API_KEY: 'test-key', ...env }));
  let r = await app.inject({ method: 'POST', url: path, payload });
  for (let i = 1; i < times; i++) r = await app.inject({ method: 'POST', url: path, payload });
  await app.close();
  return r;
};
const lines = (s: string) =>
  s
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));

it('streams a summary line by line', async () => {
  const r = await ask({}, '/v1/ai/summarize', { text, length: 'short' });
  expect(lines(r.body)).toEqual([{ text: 'Tea ' }, { text: 'costs 60.' }, { done: true }]);
  const { body, headers } = seen.at(-1)!;
  expect(body.model).toBe('claude-opus-5-6');
  expect(body.messages[0].content).toContain(text);
  expect(body.fallbacks).toBe('default');
  expect(headers['anthropic-beta']).toContain('server-side-fallback');
});
it('translates, and leaves the fallback out for Haiku', async () => {
  const r = await ask({ CLAUDE_MODEL: 'claude-haiku-5-5' }, '/v1/ai/translate', { text, language: 'Nepali' });
  expect(lines(r.body).at(-1)).toEqual({ done: true });
  const { body } = seen.at(-1)!;
  expect(body.system).toContain('Nepali');
  expect(body).not.toHaveProperty('fallbacks');
});
it('explains a refusal and a result that was cut off', async () => {
  stop = 'refusal';
  expect(lines((await ask({}, '/v1/ai/translate', { text, language: 'Hindi' })).body).at(-1).error).toMatch(
    /declined/,
  );
  stop = 'max_tokens';
  expect(lines((await ask({}, '/v1/ai/translate', { text, language: 'Hindi' })).body).at(-1).error).toMatch(
    /too long/,
  );
  stop = 'end_turn';
});
it('explains a bad key without leaking details', async () => {
  status = 401;
  const r = await ask({}, '/v1/ai/translate', { text, language: 'Hindi' });
  status = 200;
  expect(lines(r.body)).toEqual([{ error: 'The AI key on this server is not valid.' }]);
});
it('stops at the daily limit and when no key is set', async () => {
  expect(
    (await ask({ AI_DAILY_LIMIT: '1' }, '/v1/ai/translate', { text, language: 'Hindi' }, 2)).statusCode,
  ).toBe(429);
  expect(
    (await ask({ ANTHROPIC_API_KEY: '' }, '/v1/ai/translate', { text, language: 'Hindi' })).statusCode,
  ).toBe(503);
});
