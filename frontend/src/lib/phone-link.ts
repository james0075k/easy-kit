import { UserError } from '../engines/options.ts';
import { postJson } from './api.ts';

/**
 * Sends photos straight from a phone to a computer (WebRTC).
 * Our server only passes one sealed note each way, so that the two can find each other.
 * The key that opens the notes is in the part of the link after the #, which browsers never send to a server.
 */
export type LinkState = 'waiting' | 'joining' | 'connected' | 'closed' | 'failed' | 'expired';
const patience = 15_000,
  maxPhoto = 20_000_000,
  piece = 16_384;

const toText = (b: Uint8Array) =>
  btoa(Array.from(b, (x) => String.fromCharCode(x)).join(''))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const toBytes = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Locks a note. `about` ties it to this code and direction, so a note can't be swapped for another. */
export async function seal(key: string, about: string, text: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', toBytes(key), 'AES-GCM', false, ['encrypt']),
    iv = crypto.getRandomValues(new Uint8Array(12)),
    e = new TextEncoder();
  const body = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: e.encode(about) }, k, e.encode(text)),
  );
  const all = new Uint8Array(12 + body.length);
  all.set(iv);
  all.set(body, 12);
  return toText(all);
}
export async function unseal(key: string, about: string, note: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', toBytes(key), 'AES-GCM', false, ['decrypt']),
    all = toBytes(note);
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: all.slice(0, 12), additionalData: new TextEncoder().encode(about) },
      k,
      all.slice(12),
    ),
  );
}
export const readCode = (hash: string) => {
  const m = hash.match(/^#([\w-]{22})\.([\w-]{22})$/);
  return m ? { code: m[1], key: m[2] } : null;
};

function check() {
  if (typeof RTCPeerConnection === 'undefined' || !crypto.subtle)
    throw new UserError('This browser cannot connect two devices. Try the latest Chrome, Safari or Firefox.');
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Waits for the other side's note. Gives nothing when the code has run out or `signal` stops it. */
async function waitFor(code: string, token: string, ends: number, signal: AbortSignal) {
  while (!signal.aborted && Date.now() < ends)
    try {
      const r = (await (await postJson('/v1/pair/wait', { code, token }, signal)).json()) as {
        data?: string;
        gone?: boolean;
      };
      if (r.data) return r.data;
      if (r.gone) return null;
    } catch {
      // A dropped request is no reason to give up on the code.
      if (!signal.aborted) await pause(2000);
    }
  return null;
}
/** Our own description of this device, with every address it can be reached at. */
async function describe(pc: RTCPeerConnection) {
  await pc.setLocalDescription();
  if (pc.iceGatheringState !== 'complete')
    await Promise.race([
      new Promise<void>((r) =>
        pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && r()),
      ),
      pause(3000),
    ]);
  return JSON.stringify(pc.localDescription);
}

/** The side that shows the QR code. `photo` runs for one picture at a time and says if it could be read. */
export async function invite(on: {
  state: (s: LinkState) => void;
  photo: (b: Blob) => Promise<boolean>;
}): Promise<{ url: string; stop: () => void }> {
  check();
  const { code, token, seconds } = (await (await postJson('/v1/pair', {})).json()) as {
    code: string;
    token: string;
    seconds: number;
  };
  const key = toText(crypto.getRandomValues(new Uint8Array(16))),
    ends = Date.now() + seconds * 1000,
    off = new AbortController(),
    // No outside address service is used, so nobody else learns that these two devices are talking.
    pc = new RTCPeerConnection({ iceServers: [] });
  let state = 'waiting' as LinkState;
  const set = (s: LinkState) => {
    if (off.signal.aborted || s === state) return;
    state = s;
    on.state(s);
    if (s === 'closed' || s === 'failed' || s === 'expired') end();
  };
  const end = () => {
    if (off.signal.aborted) return;
    off.abort();
    pc.close();
    void postJson('/v1/pair/close', { code, token }).catch(() => {});
  };
  pc.ondatachannel = ({ channel }) => {
    channel.binaryType = 'arraybuffer';
    let parts: ArrayBuffer[] = [],
      size = 0,
      got = 0;
    channel.onopen = () => set('connected');
    channel.onclose = () => set('closed');
    channel.onmessage = async ({ data }: MessageEvent<string | ArrayBuffer>) => {
      if (typeof data === 'string') {
        size = Number(data);
        parts = [];
        got = 0;
        if (!(size > 0 && size <= maxPhoto)) set('closed');
        return;
      }
      got += data.byteLength;
      if (got > size) return set('closed');
      parts.push(data);
      if (got < size) return;
      const b = new Blob(parts, { type: 'image/jpeg' });
      parts = [];
      size = 0;
      const fine = await on.photo(b).catch(() => false);
      if (channel.readyState === 'open') channel.send(fine ? 'ok' : 'bad');
    };
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') set(state === 'connected' ? 'closed' : 'failed');
  };
  void (async () => {
    const offer = await waitFor(code, token, ends, off.signal);
    if (!offer) return set('expired');
    set('joining');
    try {
      await pc.setRemoteDescription(JSON.parse(await unseal(key, `${code} offer`, offer)));
      const answer = await seal(key, `${code} answer`, await describe(pc));
      await postJson('/v1/pair/answer', { code, token, answer }, off.signal);
      await pause(patience);
      if (state === 'joining') set('failed');
    } catch {
      set('failed');
    }
  })();
  return { url: `${location.origin}/phone#${code}.${key}`, stop: end };
}

/** The side that scanned the code. `send` gives true once the computer has the picture and could read it. */
export async function join(
  { code, key }: { code: string; key: string },
  state: (s: LinkState) => void,
): Promise<{ send: (b: Blob) => Promise<boolean>; stop: () => void }> {
  check();
  const off = new AbortController(),
    pc = new RTCPeerConnection({ iceServers: [] }),
    channel = pc.createDataChannel('photos');
  channel.bufferedAmountLowThreshold = piece * 16;
  let now = 'joining' as LinkState,
    reply: ((ok: boolean | null) => void) | undefined;
  const end = () => {
    off.abort();
    pc.close();
    reply?.(null);
  };
  const set = (s: LinkState) => {
    if (off.signal.aborted || s === now) return;
    now = s;
    if (s !== 'connected') end();
    state(s);
  };
  channel.onopen = () => set('connected');
  channel.onclose = () => set('closed');
  channel.onmessage = ({ data }) => reply?.(data === 'ok');
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') set(now === 'connected' ? 'closed' : 'failed');
  };
  let token: string;
  try {
    const offer = await seal(key, `${code} offer`, await describe(pc));
    ({ token } = (await (await postJson('/v1/pair/join', { code, offer })).json()) as { token: string });
  } catch (e) {
    end();
    throw e;
  }
  void (async () => {
    const answer = await waitFor(code, token, Date.now() + patience, off.signal);
    if (!answer) return set('failed');
    try {
      await pc.setRemoteDescription(JSON.parse(await unseal(key, `${code} answer`, answer)));
      await pause(patience);
      if (now === 'joining') set('failed');
    } catch {
      set('failed');
    }
  })();
  return {
    stop: end,
    async send(b) {
      if (channel.readyState !== 'open') throw new Error('not connected');
      const answer = new Promise<boolean | null>((r) => (reply = r)),
        data = await b.arrayBuffer();
      channel.send(String(data.byteLength));
      for (let i = 0; i < data.byteLength; i += piece) {
        // Wait for the network rather than filling the phone's memory.
        while (channel.bufferedAmount > piece * 64 && channel.readyState === 'open')
          await Promise.race([
            new Promise((r) => channel.addEventListener('bufferedamountlow', r, { once: true })),
            pause(500),
          ]);
        channel.send(data.slice(i, i + piece));
      }
      const ok = await answer;
      reply = undefined;
      if (ok === null) throw new Error('closed');
      return ok;
    },
  };
}
