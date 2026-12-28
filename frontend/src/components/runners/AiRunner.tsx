'use client';
import { useRef, useState, type ReactNode } from 'react';
import { UserError } from '@/engines/options';
import { postJson } from '@/lib/api';
import { download } from '@/lib/files';
import { Icon } from '../Icon';
import { Copy, DropZone, errorText, explain, Problem, Progress } from '../ui';

/** The code marks the result's language, so Nepali gets its own number shapes and screen readers the right voice. */
const langs: Record<string, string> = {
  English: 'en',
  Nepali: 'ne',
  Hindi: 'hi',
  Bengali: 'bn',
  Spanish: 'es',
  French: 'fr',
  German: 'de',
  Portuguese: 'pt',
  Arabic: 'ar',
  'Chinese (Simplified)': 'zh-Hans',
  Japanese: 'ja',
  Korean: 'ko',
  Russian: 'ru',
  Italian: 'it',
  Indonesian: 'id',
  Turkish: 'tr',
};
/** Shows simple Markdown as real elements. Text is never put on the page as HTML. */
function Markdown({ text }: { text: string }) {
  const inline = (s: string) =>
    s
      .split(/(\*\*[^*]+\*\*)/)
      .map((p, i) => (p.startsWith('**') && p.length > 4 ? <b key={i}>{p.slice(2, -2)}</b> : p));
  return (
    <div className="md">
      {text
        .split(/\n{2,}|\n(?=#)|(?<=^#.*)\n/m)
        .filter((b) => b.trim())
        .map((b, i) => {
          const h = b.match(/^#+\s+(.*)/);
          const l = b.trim().split('\n');
          return h ? (
            <h3 key={i}>{inline(h[1])}</h3>
          ) : l.every((x) => /^\s*[-*•]\s/.test(x)) ? (
            <ul key={i}>
              {l.map((x, j) => (
                <li key={j}>{inline(x.replace(/^\s*[-*•]\s+/, ''))}</li>
              ))}
            </ul>
          ) : (
            <p key={i} style={{ whiteSpace: 'pre-line' }}>
              {inline(b.trim())}
            </p>
          );
        })}
    </div>
  );
}
export default function AiRunner({ slug }: { slug: string }) {
  const sum = slug === 'ai-summarizer',
    [text, setText] = useState(''),
    [name, setName] = useState(''),
    [lang, setLang] = useState(sum ? 'same' : 'Nepali'),
    [outLang, setOutLang] = useState<string>(),
    [length, setLength] = useState('medium');
  const [busy, setBusy] = useState(''),
    [bad, setBad] = useState<ReactNode>(''),
    [out, setOut] = useState(''),
    stop = useRef<AbortController | null>(null);
  async function open([f]: File[]) {
    setBusy('Reading your PDF');
    setBad('');
    try {
      const [{ view }, { plainText }] = await Promise.all([
        import('@/engines/files/pdf-core'),
        import('@/engines/files/pdf-text'),
      ]);
      const d = await view(f);
      try {
        const t = await plainText(d);
        if (!t) throw new UserError('This PDF has no text in it. It is probably a scan.', 'ocr-pdf');
        setText(t);
        setName(f.name);
      } finally {
        void d.loadingTask.destroy();
      }
    } catch (e) {
      setBad(explain(e, [f]));
    } finally {
      setBusy('');
    }
  }
  async function go() {
    setBusy(sum ? 'Writing the summary' : 'Translating');
    setBad('');
    setOut('');
    setOutLang(langs[lang]);
    stop.current = new AbortController();
    try {
      const res = await postJson(
        sum ? '/v1/ai/summarize' : '/v1/ai/translate',
        sum ? { text, length, language: lang } : { text, language: lang },
        stop.current.signal,
      );
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      let rest = '',
        finished = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        rest += value;
        const lines = rest.split('\n');
        rest = lines.pop()!;
        for (const l of lines) {
          const m = JSON.parse(l) as { text?: string; error?: string; done?: boolean };
          if (m.error) throw new UserError(m.error);
          if (m.done) finished = true;
          if (m.text) setOut((o) => o + m.text);
        }
      }
      if (!finished) throw new UserError('The connection was cut before the result was complete. Try again.');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setBad(errorText(e));
    } finally {
      setBusy('');
    }
  }
  return (
    <div className="stack">
      {!text && !busy && <DropZone accept=".pdf,application/pdf" noun="PDF" onFiles={(f) => void open(f)} />}
      <label className="field">
        <span className="lab">{name ? `Text from ${name}` : 'Or paste text'}</span>
        <textarea className="in" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="opts">
        {sum && (
          <label className="field">
            <span className="lab">Length</span>
            <select className="in" value={length} onChange={(e) => setLength(e.target.value)}>
              <option value="short">Short</option>
              <option value="medium">Medium</option>
              <option value="long">Detailed</option>
            </select>
          </label>
        )}
        <label className="field">
          <span className="lab">{sum ? 'Write it in' : 'Translate to'}</span>
          <select className="in" value={lang} onChange={(e) => setLang(e.target.value)}>
            {sum && <option value="same">Same language as the text</option>}
            {Object.keys(langs).map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="row">
        {busy ? (
          <button className="btn" onClick={() => stop.current?.abort()}>
            Stop
          </button>
        ) : (
          <button className="btn main" disabled={!text.trim()} onClick={() => void go()}>
            <Icon name="arrow-right" />
            {sum ? 'Summarize' : 'Translate'}
          </button>
        )}
        {text && !busy && (
          <button
            className="btn"
            onClick={() => {
              setText('');
              setName('');
              setOut('');
            }}
          >
            Clear
          </button>
        )}
      </div>
      {busy && <Progress value={-1} label={busy} />}
      <Problem>{bad}</Problem>
      {out && (
        <section className="stack">
          <div className="row">
            <h2 className="grow">{sum ? 'Summary' : 'Translation'}</h2>
            <Copy text={out} />
            <button
              className="btn mini"
              onClick={() =>
                download({
                  name: sum ? 'summary.md' : 'translation.txt',
                  blob: new Blob([out], { type: 'text/plain' }),
                })
              }
            >
              <Icon name="download" />
              Save
            </button>
          </div>
          <div className="out" lang={outLang} dir="auto" style={{ whiteSpace: 'normal', maxHeight: 'none' }}>
            <Markdown text={out} />
          </div>
        </section>
      )}
    </div>
  );
}
