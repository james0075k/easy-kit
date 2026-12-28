'use client';
import { useEffect, useState } from 'react';
import { formatNumber } from '@/engines/units';
import { hexToRgb } from '@/engines/text/web';
import { getJson } from '@/lib/api';
import { download, formatBytes } from '@/lib/files';
import { Icon } from '../Icon';
import { Answers, Copy, DropZone, errorText, Problem, Progress } from '../ui';

const readUrl = (f: Blob) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = no;
    r.readAsDataURL(f);
  });

export function ImageToBase64() {
  const [uri, setUri] = useState(''),
    [bare, setBare] = useState(false),
    text = bare ? uri.slice(uri.indexOf(',') + 1) : uri;
  if (!uri)
    return <DropZone accept="image/*" noun="picture" onFiles={async ([f]) => setUri(await readUrl(f))} />;
  return (
    <div className="stack">
      <img src={uri} alt="Your picture" style={{ maxHeight: 180 }} />
      <div className="row">
        <label className="check grow">
          <input type="checkbox" checked={bare} onChange={(e) => setBare(e.target.checked)} />
          Leave out the “data:” part
        </label>
        <Copy text={text} />
        <button className="btn mini" onClick={() => setUri('')}>
          Choose another picture
        </button>
      </div>
      <output className="out mono">{text.length > 60000 ? `${text.slice(0, 60000)}…` : text}</output>
      <p className="muted small">{formatBytes(text.length)} of text. Copy always gives you all of it.</p>
    </div>
  );
}
export function Base64ToImage() {
  const [text, setText] = useState(''),
    [ok, setOk] = useState(true),
    t = text.trim().replace(/\s/g, '');
  const bare = t.replace(/^data:[^,]*,/, ''),
    type =
      t.match(/^data:(image\/[\w.+-]+)/)?.[1] ??
      (bare.startsWith('/9j/')
        ? 'image/jpeg'
        : bare.startsWith('R0lG')
          ? 'image/gif'
          : bare.startsWith('UklG')
            ? 'image/webp'
            : bare.startsWith('PHN2') || bare.startsWith('PD94')
              ? 'image/svg+xml'
              : 'image/png');
  const uri = t ? `data:${type};base64,${bare}` : '';
  return (
    <div className="stack">
      <label className="field">
        <span className="lab">Base64 text</span>
        <textarea
          className="in mono"
          value={text}
          spellCheck={false}
          placeholder="data:image/png;base64,iVBORw0…"
          onChange={(e) => {
            setText(e.target.value);
            setOk(true);
          }}
        />
      </label>
      {uri && ok && (
        <>
          <img
            src={uri}
            alt="Picture from your Base64 text"
            style={{ maxHeight: 320 }}
            onError={() => setOk(false)}
          />
          <div className="row">
            <button
              className="btn main"
              onClick={() => {
                const b = Uint8Array.from(atob(bare), (c) => c.charCodeAt(0));
                download({
                  name: `picture.${type.split('/')[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg')}`,
                  blob: new Blob([b], { type }),
                });
              }}
            >
              <Icon name="download" />
              Save picture
            </button>
          </div>
        </>
      )}
      <Problem>{!ok && 'This text does not hold a picture. Check that you copied all of it.'}</Problem>
    </div>
  );
}
const useClient = <T,>(f: () => T | Promise<T>): T | null => {
  const [v, set] = useState<T | null>(null);
  useEffect(() => {
    let on = true;
    void Promise.resolve(f()).then((x) => {
      if (on) set(x);
    });
    return () => {
      on = false;
    }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return v;
};
function readBrowser() {
  const ua = navigator.userAgent,
    find = (r: RegExp) => ua.match(r)?.[1];
  const name = (
    [
      ['Edge', /Edg(?:A|iOS)?\/([\d.]+)/],
      ['Opera', /OPR\/([\d.]+)/],
      ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
      ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
      ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
      ['Safari', /Version\/([\d.]+).*Safari/],
    ] as [string, RegExp][]
  ).find(([, r]) => r.test(ua));
  const os = /Android ([\d.]+)/.test(ua)
    ? `Android ${find(/Android ([\d.]+)/)}`
    : /iPhone|iPad/.test(ua)
      ? `iOS ${find(/OS ([\d_]+)/)?.replace(/_/g, '.')}`
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X/.test(ua)
          ? 'macOS'
          : /CrOS/.test(ua)
            ? 'ChromeOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'Unknown';
  return { name: name ? `${name[0]} ${name[1].exec(ua)![1].split('.')[0]}` : 'Unknown', os, ua };
}
export function Browser() {
  const b = useClient(readBrowser);
  if (!b) return <Progress value={-1} label="Looking" />;
  return (
    <Answers
      rows={[
        ['Browser', b.name],
        ['System', b.os],
        ['Language', navigator.languages.join(', ')],
        ['Cookies', navigator.cookieEnabled ? 'On' : 'Off'],
        ['Time zone', Intl.DateTimeFormat().resolvedOptions().timeZone],
        ['Processor threads', navigator.hardwareConcurrency],
      ]}
    />
  );
}
export function Agent() {
  const b = useClient(readBrowser);
  return b ? (
    <div className="stack">
      <output className="out mono" style={{ minHeight: 0 }}>
        {b.ua}
      </output>
      <div className="row">
        <Copy text={b.ua} label="Copy user agent" />
      </div>
      <Answers
        rows={[
          ['Reads as', b.name],
          ['System', b.os],
        ]}
      />
    </div>
  ) : (
    <Progress value={-1} label="Looking" />
  );
}
export function Screen() {
  const [, tick] = useState(0),
    on = useClient(() => true);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    addEventListener('resize', f);
    return () => removeEventListener('resize', f);
  }, []);
  if (!on) return <Progress value={-1} label="Measuring" />;
  const r = devicePixelRatio;
  return (
    <Answers
      rows={[
        ['Screen', `${Math.round(screen.width * r)} × ${Math.round(screen.height * r)} pixels`],
        ['Screen in CSS pixels', `${screen.width} × ${screen.height}`],
        ['This window', `${innerWidth} × ${innerHeight}`],
        ['Pixel density', `${+r.toFixed(2)}×`],
        ['Colour depth', `${screen.colorDepth} bit`],
        ['Direction', innerWidth > innerHeight ? 'Landscape' : 'Portrait'],
      ]}
    />
  );
}
export function QrMake() {
  const [kind, setKind] = useState('text'),
    [text, setText] = useState('https://example.com'),
    [w, setW] = useState({ s: '', p: '', t: 'WPA' }),
    [dark, setDark] = useState('#0b211b'),
    [png, setPng] = useState(''),
    [bad, setBad] = useState('');
  const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1'),
    value =
      kind === 'wifi'
        ? w.s
          ? `WIFI:T:${w.t};S:${esc(w.s)};${w.t === 'nopass' ? '' : `P:${esc(w.p)};`};`
          : ''
        : text;
  const opt = { margin: 3, errorCorrectionLevel: 'M' as const, color: { dark, light: '#ffffff' } };
  useEffect(() => {
    let on = true;
    if (!value) {
      setPng('');
      return;
    }
    void import('qrcode')
      .then((q) => q.toDataURL(value, { ...opt, width: 1024 }))
      .then(
        (u) => {
          if (on) {
            setPng(u);
            setBad('');
          }
        },
        () => {
          if (on) {
            setPng('');
            setBad('That is too much text for one QR code. Keep it under about 2,300 characters.');
          }
        },
      );
    return () => {
      on = false;
    }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, dark]);
  return (
    <div className="two">
      <div className="stack" style={{ alignContent: 'start' }}>
        <label className="field">
          <span className="lab">What is it for</span>
          <select className="in" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="text">Link or text</option>
            <option value="wifi">Wi-Fi login</option>
          </select>
        </label>
        {kind === 'text' ? (
          <label className="field">
            <span className="lab">Link or text</span>
            <textarea
              className="in"
              style={{ minHeight: '7rem' }}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
        ) : (
          <>
            <label className="field">
              <span className="lab">Network name</span>
              <input className="in" value={w.s} onChange={(e) => setW({ ...w, s: e.target.value })} />
            </label>
            <label className="field">
              <span className="lab">Security</span>
              <select className="in" value={w.t} onChange={(e) => setW({ ...w, t: e.target.value })}>
                <option value="WPA">WPA or WPA2</option>
                <option value="WEP">WEP</option>
                <option value="nopass">No password</option>
              </select>
            </label>
            {w.t !== 'nopass' && (
              <label className="field">
                <span className="lab">Password</span>
                <input className="in" value={w.p} onChange={(e) => setW({ ...w, p: e.target.value })} />
              </label>
            )}
          </>
        )}
        <label className="field">
          <span className="lab">Colour</span>
          <input type="color" className="in" value={dark} onChange={(e) => setDark(e.target.value)} />
          <span className="hint">Keep it dark so that phones can read it.</span>
        </label>
      </div>
      <div className="stack" style={{ justifyItems: 'center', alignContent: 'start' }}>
        {png ? (
          <>
            <img src={png} alt="Your QR code" width={280} height={280} style={{ borderRadius: 14 }} />
            <div className="row">
              <button
                className="btn main"
                onClick={async () => download({ name: 'qr-code.png', blob: await (await fetch(png)).blob() })}
              >
                <Icon name="download" />
                PNG
              </button>
              <button
                className="btn"
                onClick={async () => {
                  const q = await import('qrcode');
                  download({
                    name: 'qr-code.svg',
                    blob: new Blob([await q.toString(value, { ...opt, type: 'svg' })], {
                      type: 'image/svg+xml',
                    }),
                  });
                }}
              >
                <Icon name="download" />
                SVG
              </button>
            </div>
          </>
        ) : (
          <p className="muted">Fill in the details to see your code.</p>
        )}
        <Problem>{bad}</Problem>
      </div>
    </div>
  );
}
export function QrRead() {
  const [text, setText] = useState(''),
    [bad, setBad] = useState('');
  async function read([f]: File[]) {
    setText('');
    setBad('');
    try {
      const [{ pictureCanvas }, { resize }, { default: jsQR }] = await Promise.all([
          import('@/engines/files/pdf-core'),
          import('@/engines/files/image'),
          import('jsqr'),
        ]),
        c = await pictureCanvas(f);
      for (const side of [1000, 1800, 500]) {
        const k = Math.min(1, side / Math.max(c.width, c.height)),
          r = resize(c, c.width * k, c.height * k),
          d = r.getContext('2d')!.getImageData(0, 0, r.width, r.height),
          q = jsQR(d.data, d.width, d.height);
        if (q) return setText(q.data);
      }
      setBad('No QR code was found. Try a sharper picture, or crop it closer to the code.');
    } catch (e) {
      setBad(errorText(e));
    }
  }
  return (
    <div className="stack">
      <DropZone accept="image/*" noun="picture" onFiles={(f) => void read(f)} />
      <Problem>{bad}</Problem>
      {text && (
        <>
          <output className="out" style={{ minHeight: 0 }}>
            {text}
          </output>
          <div className="row">
            <Copy text={text} />
            {/^https?:\/\//i.test(text) && (
              <a className="btn mini" href={text} target="_blank" rel="noopener noreferrer nofollow">
                Open link
              </a>
            )}
          </div>
          <p className="muted small">Check where a link leads before you open it.</p>
        </>
      )}
    </div>
  );
}
export function OpenUrls() {
  const [text, setText] = useState(''),
    [bad, setBad] = useState(''),
    urls = text
      .split(/\s+/)
      .filter(Boolean)
      .flatMap((l) => {
        try {
          const u = new URL(/^https?:\/\//i.test(l) ? l : `https://${l}`);
          return u.hostname.includes('.') ? [u.href] : [];
        } catch {
          return [];
        }
      });
  const go = () => {
    let blocked = 0;
    for (const u of urls.slice(0, 50)) {
      const w = open('about:blank', '_blank');
      if (w) {
        w.opener = null;
        w.location.href = u;
      } else blocked++;
    }
    setBad(
      blocked ? `Your browser blocked ${blocked} of these. Allow pop-ups for this site, then try again.` : '',
    );
  };
  return (
    <div className="stack">
      <label className="field">
        <span className="lab">Links, one per line</span>
        <textarea
          className="in mono"
          value={text}
          placeholder={'example.com\nhttps://example.org'}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="row">
        <button className="btn main" disabled={!urls.length} onClick={go}>
          Open {urls.length || ''} link{urls.length === 1 ? '' : 's'}
        </button>
        {urls.length > 50 && <span className="muted">The first 50 will open.</span>}
      </div>
      <Problem>{bad}</Problem>
    </div>
  );
}
interface Rates {
  base: string;
  updated: string;
  rates: Record<string, number>;
}
export function Currency() {
  const [n, setN] = useState('100'),
    [a, setA] = useState('USD'),
    [b, setB] = useState('NPR'),
    [d, setD] = useState<Rates | null>(null),
    [bad, setBad] = useState('');
  useEffect(() => {
    const c = new AbortController();
    getJson<Rates>('/v1/currency?base=USD', c.signal).then(setD, (e) => {
      if (!c.signal.aborted) setBad(errorText(e));
    });
    return () => c.abort();
  }, []);
  if (bad) return <Problem>{bad}</Problem>;
  if (!d) return <Progress value={-1} label="Getting today’s rates" />;
  const names = new Intl.DisplayNames(['en'], { type: 'currency' }),
    list = Object.keys(d.rates)
      .map((c) => [c, names.of(c) ?? c])
      .sort((x, y) => x[1].localeCompare(y[1])),
    rate = d.rates[b] / d.rates[a],
    v = Number(n) * rate;
  const pick = (l: string, x: string, s: (v: string) => void) => (
    <select className="in" aria-label={l} value={x} onChange={(e) => s(e.target.value)}>
      {list.map(([c, t]) => (
        <option key={c} value={c}>
          {t} ({c})
        </option>
      ))}
    </select>
  );
  return (
    <div className="stack">
      <div className="swap">
        <div className="stack" style={{ gap: '.5rem' }}>
          <label className="field">
            <span className="lab">Amount</span>
            <input className="in" type="number" step="any" value={n} onChange={(e) => setN(e.target.value)} />
          </label>
          {pick('From', a, setA)}
        </div>
        <button
          className="btn sq"
          aria-label="Swap currencies"
          onClick={() => {
            setA(b);
            setB(a);
          }}
        >
          <Icon name="arrow-left-right" />
        </button>
        <div className="stack" style={{ gap: '.5rem' }}>
          <div className="field">
            <span className="lab">Result</span>
            <output className="in" style={{ fontWeight: 640 }} aria-live="polite">
              {v.toLocaleString('en', { maximumFractionDigits: v < 1 ? 6 : 2 })}
            </output>
          </div>
          {pick('To', b, setB)}
        </div>
      </div>
      <p>
        1 {a} = {formatNumber(+rate.toPrecision(6))} {b}
      </p>
      <p className="muted small">
        Updated{' '}
        {new Date(d.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.{' '}
        <a href="https://www.exchangerate-api.com">Rates By Exchange Rate API</a>
      </p>
    </div>
  );
}
export function Color() {
  const [hex, setHex] = useState('#0F9F8D'),
    [text, setText] = useState('#0F9F8D'),
    [bad, setBad] = useState('');
  const [r, g, b] = hexToRgb(hex)
      .match(/[\d.]+/g)!
      .map(Number),
    [R, G, B] = [r / 255, g / 255, b / 255],
    hi = Math.max(R, G, B),
    lo = Math.min(R, G, B),
    L = (hi + lo) / 2,
    d = hi - lo,
    S = d ? d / (1 - Math.abs(2 * L - 1)) : 0,
    H = !d ? 0 : hi === R ? ((G - B) / d + 6) % 6 : hi === G ? (B - R) / d + 2 : (R - G) / d + 4;
  const lin = [R, G, B].map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)),
    lms = [
      [0.4122214708, 0.5363325363, 0.0514459929],
      [0.2119034982, 0.6806995451, 0.1073969566],
      [0.0883024619, 0.2817188376, 0.6299787005],
    ].map((m) => Math.cbrt(m[0] * lin[0] + m[1] * lin[1] + m[2] * lin[2])),
    ok = [
      [0.2104542553, 0.793617785, -0.0040720468],
      [1.9779984951, -2.428592205, 0.4505937099],
      [0.0259040371, 0.7827717662, -0.808675766],
    ].map((m) => m[0] * lms[0] + m[1] * lms[1] + m[2] * lms[2]);
  const C = Math.hypot(ok[1], ok[2]),
    lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2],
    k = 1 - hi,
    pc = (x: number) => `${Math.round(x * 100)}%`;
  const rows: [string, string][] = [
    ['HEX', hex.toUpperCase()],
    ['RGB', `rgb(${r}, ${g}, ${b})`],
    ['HSL', `hsl(${Math.round(H * 60)}, ${pc(S)}, ${pc(L)})`],
    [
      'OKLCH',
      `oklch(${(ok[0] * 100).toFixed(1)}% ${C.toFixed(3)} ${C < 0.0005 ? 0 : (((Math.atan2(ok[2], ok[1]) * 180) / Math.PI + 360) % 360).toFixed(1)})`,
    ],
    [
      'CMYK',
      k === 1
        ? 'cmyk(0%, 0%, 0%, 100%)'
        : `cmyk(${[R, G, B].map((x) => pc((1 - x - k) / (1 - k))).join(', ')}, ${pc(k)})`,
    ],
  ];
  const type = (s: string) => {
    setText(s);
    try {
      const c = s.trim(),
        t = c.startsWith('#') || /^[0-9a-f]{3,8}$/i.test(c);
      if (t) {
        hexToRgb(c);
        const h = c.replace('#', '');
        setHex(
          '#' +
            (h.length < 6
              ? [...h]
                  .slice(0, 3)
                  .map((x) => x + x)
                  .join('')
              : h.slice(0, 6)),
        );
      } else {
        const g2 = document.createElement('canvas').getContext('2d')!;
        if (!CSS.supports('color', c)) throw 0;
        g2.fillStyle = c;
        g2.fillRect(0, 0, 1, 1);
        const p = g2.getImageData(0, 0, 1, 1).data;
        setHex('#' + [...p.slice(0, 3)].map((x) => x.toString(16).padStart(2, '0')).join(''));
      }
      setBad('');
    } catch {
      setBad('Type a colour such as #0F9F8D, rgb(15, 159, 141) or teal.');
    }
  };
  return (
    <div className="stack">
      <div className="row">
        <input
          type="color"
          className="in"
          style={{ height: 60 }}
          aria-label="Pick a colour"
          value={hex}
          onChange={(e) => {
            setHex(e.target.value);
            setText(e.target.value.toUpperCase());
            setBad('');
          }}
        />
        <label className="field grow">
          <span className="lab">Any colour</span>
          <input className="in mono" value={text} onChange={(e) => type(e.target.value)} />
        </label>
      </div>
      <Problem>{bad}</Problem>
      <div className="scroll">
        <table className="table">
          <tbody>
            {rows.map(([l, v]) => (
              <tr key={l}>
                <th>{l}</th>
                <td className="mono">{v}</td>
                <td>
                  <Copy text={v} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="two">
        {(
          [
            ['#ffffff', 'White text', 1],
            ['#000000', 'Black text', 0],
          ] as const
        ).map(([c, l, y]) => {
          const ratio = (Math.max(lum, y) + 0.05) / (Math.min(lum, y) + 0.05);
          return (
            <p key={c} style={{ background: hex, color: c, padding: '1rem', borderRadius: 14 }}>
              <b>{l}</b>
              <br />
              {ratio.toFixed(2)}:1,{' '}
              {ratio >= 4.5 ? 'easy to read' : ratio >= 3 ? 'large text only' : 'too faint'}
            </p>
          );
        })}
      </div>
    </div>
  );
}
export function YouTube() {
  const [t, setT] = useState(''),
    id = t.trim().match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/|^)([\w-]{11})(?:[?&/#]|$)/)?.[1];
  return (
    <div className="stack">
      <label className="field">
        <span className="lab">YouTube link</span>
        <input
          className="in"
          value={t}
          placeholder="https://www.youtube.com/watch?v=…"
          onChange={(e) => setT(e.target.value)}
        />
      </label>
      <Problem>{t && !id && 'That does not look like a YouTube video link.'}</Problem>
      {id && (
        <div className="two">
          {[
            ['maxresdefault', 'Largest, 1280 × 720'],
            ['sddefault', '640 × 480'],
            ['hqdefault', '480 × 360'],
            ['mqdefault', '320 × 180'],
          ].map(([f, l]) => (
            <figure key={f} className="stack" style={{ gap: '.4rem', alignContent: 'start' }}>
              <img
                src={`https://i.ytimg.com/vi/${id}/${f}.jpg`}
                alt={`Thumbnail, ${l}`}
                style={{ borderRadius: 12 }}
              />
              <figcaption className="row small">
                <span className="grow">{l}</span>
                <a
                  className="btn mini"
                  href={`https://i.ytimg.com/vi/${id}/${f}.jpg`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open full size
                </a>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {id && (
        <p className="muted small">
          Not every video has the largest size. To save one, open it and choose Save image.
        </p>
      )}
    </div>
  );
}
export function MyIp() {
  const [ip, setIp] = useState(''),
    [bad, setBad] = useState('');
  useEffect(() => {
    getJson<{ ip: string }>('/v1/ip').then(
      (r) => setIp(r.ip),
      (e) => setBad(errorText(e)),
    );
  }, []);
  return bad ? (
    <Problem>{bad}</Problem>
  ) : ip ? (
    <div className="stack">
      <Answers
        rows={[
          ['Your public IP address', ip],
          ['Version', ip.includes(':') ? 'IPv6' : 'IPv4'],
        ]}
      />
      <div className="row">
        <Copy text={ip} label="Copy address" />
      </div>
    </div>
  ) : (
    <Progress value={-1} label="Looking" />
  );
}
export function IpLookup() {
  const [ip, setIp] = useState(''),
    [busy, setBusy] = useState(false),
    [bad, setBad] = useState(''),
    [r, setR] = useState<Record<string, string | null> | null>(null);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setBad('');
    setR(null);
    try {
      setR(await getJson(`/v1/ip/lookup?ip=${encodeURIComponent(ip.trim())}`));
    } catch (x) {
      setBad(errorText(x));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack" onSubmit={(e) => void go(e)}>
      <label className="field">
        <span className="lab">IP address</span>
        <input
          className="in mono"
          required
          value={ip}
          placeholder="8.8.8.8"
          onChange={(e) => setIp(e.target.value)}
        />
      </label>
      {busy ? (
        <Progress value={-1} label="Asking the registry" />
      ) : (
        <div className="row">
          <button className="btn main">Look up</button>
        </div>
      )}
      <Problem>{bad}</Problem>
      {r && (
        <Answers
          rows={(
            [
              ['Owner', r.owner ?? r.network],
              ['Network name', r.network],
              ['Country', r.country && new Intl.DisplayNames(['en'], { type: 'region' }).of(r.country)],
              ['Address range', r.range],
              ['Abuse contact', r.abuse],
              ['Registry', r.registry],
            ] as [string, string | null][]
          ).filter((x): x is [string, string] => !!x[1])}
        />
      )}
    </form>
  );
}
