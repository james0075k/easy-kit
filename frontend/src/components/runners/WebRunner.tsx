'use client';
import { useState, type ReactNode } from 'react';
import { getJson, postJson } from '@/lib/api';
import { download, formatBytes, type Output } from '@/lib/files';
import { Icon } from '../Icon';
import { Answers, Copy, errorText, Problem, Progress, Results } from '../ui';

interface Facts {
  url: string;
  status: number;
  redirects: { from: string; status: number }[];
  firstByteMs: number;
  totalMs: number;
  wireBytes: number;
  bytes: number;
  encoding: string | null;
  type: string | null;
  server: string | null;
  source?: string;
  score?: number;
  checks?: { name: string; ok: boolean; detail: string }[];
  times?: (number | null)[];
}
const meaning = (s: number) =>
  s < 300
    ? 'Up and working'
    : s < 400
      ? 'Redirecting'
      : s === 401 || s === 403
        ? 'Up, but it refuses visitors like us'
        : s === 404
          ? 'Up, but this page does not exist'
          : s < 500
            ? 'Up, but it rejected the request'
            : 'Down, or having problems';
const show: Record<string, (f: Facts) => ReactNode> = {
  'website-status-checker': (f) => (
    <Answers
      rows={[
        ['Status', meaning(f.status)],
        ['Code', f.status],
        ['Answered in', `${f.firstByteMs} ms`],
        ['Final address', f.url],
        [
          'Redirects',
          f.redirects.length ? f.redirects.map((r) => `${r.from} (${r.status})`).join(', then ') : 'none',
        ],
        ['Server software', f.server ?? 'not shown'],
      ]}
    />
  ),
  'website-speed-checker': (f) => (
    <Answers
      rows={[
        ['Whole page', `${f.totalMs} ms`],
        ['First byte', `${f.firstByteMs} ms`],
        ['Download', `${f.totalMs - f.firstByteMs} ms`],
        [
          'Verdict',
          f.firstByteMs < 300
            ? 'Fast'
            : f.firstByteMs < 800
              ? 'Fine'
              : 'Slow. Look at hosting, caching and redirects.',
        ],
        ['Redirects', f.redirects.length],
        ['Compression', f.encoding ?? 'none'],
      ]}
    />
  ),
  'page-size-checker': (f) => (
    <Answers
      rows={[
        ['HTML size', formatBytes(f.bytes)],
        ['Sent as', formatBytes(f.wireBytes)],
        [
          'Compression',
          f.encoding
            ? `${f.encoding}, saves ${Math.max(0, Math.round((1 - f.wireBytes / Math.max(1, f.bytes)) * 100))}%`
            : 'none. Turning it on would make this page smaller.',
        ],
        ['Type', f.type ?? 'not shown'],
      ]}
    />
  ),
  'ping-website': (f) => {
    const ok = f.times!.filter((t): t is number => t !== null),
      n = ok.length;
    return (
      <>
        <Answers
          rows={[
            ['Average', `${Math.round(ok.reduce((a, b) => a + b, 0) / n)} ms`],
            ['Fastest', `${Math.min(...ok)} ms`],
            ['Slowest', `${Math.max(...ok)} ms`],
            ['Answered', `${n} of ${f.times!.length}`],
          ]}
        />
        <table className="table">
          <tbody>
            {f.times!.map((t, i) => (
              <tr key={i}>
                <td>Request {i + 1}</td>
                <td>{t === null ? 'no answer' : `${t} ms`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    );
  },
  'website-seo-score-checker': (f) => (
    <>
      <Answers
        rows={[
          ['Score', `${f.score} / 100`],
          ['Passed', `${f.checks!.filter((c) => c.ok).length} of ${f.checks!.length}`],
        ]}
      />
      <ul className="checks">
        {[...f.checks!]
          .sort((a, b) => +a.ok - +b.ok)
          .map((c) => (
            <li key={c.name}>
              <Icon name={c.ok ? 'check' : 'x'} className={c.ok ? 'ok' : 'no'} />
              <div>
                <b>{c.name}</b>
                <span className="sr">{c.ok ? ' passed' : ' needs work'}</span>
                <p className="muted">{c.detail}</p>
              </div>
            </li>
          ))}
      </ul>
    </>
  ),
  'get-source-code': (f) => (
    <>
      <div className="row">
        <span className="grow">
          {formatBytes(f.bytes)} from {f.url}
        </span>
        <Copy text={f.source!} />
        <button
          className="btn mini"
          onClick={() =>
            download({ name: 'source.html', blob: new Blob([f.source!], { type: 'text/plain' }) })
          }
        >
          <Icon name="download" />
          Save
        </button>
      </div>
      <pre className="out mono">{f.source!.slice(0, 300_000)}</pre>
      {f.source!.length > 300_000 && (
        <p className="muted">Only the first part is shown. Copy and Save include everything.</p>
      )}
    </>
  ),
};
const path: Record<string, string> = {
  'ping-website': 'ping',
  'website-seo-score-checker': 'seo',
  'get-source-code': 'source',
};
export default function WebRunner({ slug }: { slug: string }) {
  const pdf = slug === 'html-to-pdf',
    [url, setUrl] = useState(''),
    [land, setLand] = useState(false),
    [busy, setBusy] = useState(false),
    [bad, setBad] = useState(''),
    [res, setRes] = useState<Facts | null>(null),
    [out, setOut] = useState<Output[] | null>(null);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setBad('');
    setRes(null);
    try {
      if (pdf) {
        const b = await (await postJson('/v1/convert/html-to-pdf', { url, landscape: land })).blob();
        setOut([
          {
            name: `${url
              .replace(/^https?:\/\//, '')
              .replace(/[^\w.-]+/g, '-')
              .slice(0, 60)}.pdf`,
            blob: b,
          },
        ]);
      } else
        setRes(await getJson<Facts>(`/v1/web/${path[slug] ?? 'inspect'}?url=${encodeURIComponent(url)}`));
    } catch (x) {
      setBad(errorText(x));
    } finally {
      setBusy(false);
    }
  }
  if (out) return <Results files={out} onReset={() => setOut(null)} />;
  return (
    <form className="stack" onSubmit={(e) => void go(e)}>
      <label className="field">
        <span className="lab">Web address</span>
        <input
          className="in"
          type="text"
          inputMode="url"
          autoCapitalize="none"
          autoComplete="url"
          required
          value={url}
          placeholder="example.com"
          onChange={(e) => setUrl(e.target.value)}
        />
      </label>
      {pdf && (
        <label className="check">
          <input type="checkbox" checked={land} onChange={(e) => setLand(e.target.checked)} />
          Landscape pages
        </label>
      )}
      {busy ? (
        <Progress value={-1} label="Opening the page" />
      ) : (
        <div className="row">
          <button className="btn main">
            {pdf ? 'Make PDF' : slug === 'get-source-code' ? 'Get source code' : 'Check website'}
          </button>
        </div>
      )}
      <Problem>{bad}</Problem>
      {res && show[slug](res)}
    </form>
  );
}
