import { expect, it } from 'vitest';
import { readCode, seal, unseal } from '../src/lib/phone-link.ts';

const key = 'AAECAwQFBgcICQoLDA0ODw',
  code = 'a'.repeat(22);
it('opens a note with the right key, code and direction only', async () => {
  const n = await seal(key, `${code} offer`, 'héllo');
  expect(n).toMatch(/^[\w-]+$/);
  expect(await unseal(key, `${code} offer`, n)).toBe('héllo');
  await expect(unseal(key, `${code} answer`, n)).rejects.toThrow();
  await expect(unseal(`B${key.slice(1)}`, `${code} offer`, n)).rejects.toThrow();
});
it('reads only a complete code from the link', () => {
  expect(readCode(`#${code}.${key}`)).toEqual({ code, key });
  expect(readCode(`#${code}`)).toBeNull();
  expect(readCode('')).toBeNull();
});
