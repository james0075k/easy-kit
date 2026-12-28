import { UserError } from '../engines/options.ts';
import { site } from '../site.config.ts';

/** Every call to the backend goes through here, so errors read the same everywhere. */
export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(site.apiUrl + path, init);
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new UserError(
      'Our server cannot be reached right now. Check your connection and try again in a minute.',
    );
  }
  if (res.ok) return res;
  const body = (await res.json().catch(() => null)) as { message?: string } | null;
  throw new UserError(
    body?.message ??
      (res.status === 429
        ? 'You have made many requests in a short time. Wait a minute and try again.'
        : 'Our server could not finish this. Try again in a minute.'),
  );
}
export const getJson = async <T>(path: string, signal?: AbortSignal) =>
  (await api(path, { signal })).json() as Promise<T>;
export const postJson = (path: string, body: unknown, signal?: AbortSignal) =>
  api(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
export async function postFile(
  path: string,
  file: File,
  fields: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<Blob> {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append('file', file);
  return (await api(path, { method: 'POST', body: form, signal })).blob();
}
