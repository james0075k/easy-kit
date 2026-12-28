'use client';
import { useEffect, useState } from 'react';
import { defaults, UserError, type Values } from '@/engines/options';
import { textEngines, type TextResult } from '@/engines/text';
import { download } from '@/lib/files';
import { Icon } from '../Icon';
import { Answers, Copy, errorText, OptionFields, Problem } from '../ui';

export default function TextRunner({ slug }: { slug: string }) {
  const e = textEngines[slug],
    hasInput = !!e.input;
  const [text, setText] = useState(''),
    [v, setV] = useState<Values>(() => defaults(e.options)),
    [n, again] = useState(0);
  const [out, setOut] = useState<TextResult>({}),
    [bad, setBad] = useState('');
  useEffect(() => {
    let on = true;
    if (hasInput && !text) {
      setOut({});
      setBad('');
      return;
    }
    const t = setTimeout(
      async () => {
        try {
          const r = await e.run(text, v);
          if (on) {
            setOut(typeof r === 'string' ? { text: r } : r);
            setBad('');
          }
        } catch (x) {
          if (on) {
            setBad(x instanceof UserError ? x.message : errorText(x));
            setOut({});
          }
        }
      },
      hasInput ? 160 : 0,
    );
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [e, hasInput, text, v, n]);
  const mono = e.mono ? ' mono' : '',
    tidy = out.text ?? out.rows?.map(([a, b]) => `${a}: ${b}`).join('\n') ?? '';
  const result = (
    <div className="stack" style={{ gap: '.6rem', alignContent: 'start' }}>
      <div className="row">
        <span className="grow" style={{ fontWeight: 560 }}>
          Result
        </span>
        {e.again && (
          <button className="btn mini" onClick={() => again(n + 1)}>
            <Icon name="refresh-cw" />
            Make another
          </button>
        )}
        <Copy text={tidy} />
        {out.text && (
          <button
            className="btn mini"
            onClick={() =>
              download({
                name: e.ext === 'htaccess' ? 'htaccess.txt' : `${slug}.${e.ext ?? 'txt'}`,
                blob: new Blob([out.text!], { type: 'text/plain' }),
              })
            }
          >
            <Icon name="download" />
            Save
          </button>
        )}
      </div>
      {out.text !== undefined || !out.rows ? (
        <output className={`out${mono}`} aria-live="polite">
          {out.text ?? <span className="muted">Your result appears here as you type.</span>}
        </output>
      ) : null}
      {out.rows && <Answers rows={out.rows} long={slug === 'md5-generator' || slug === 'url-parser'} />}
    </div>
  );
  return (
    <div className="stack">
      {!hasInput && e.options && <OptionFields options={e.options} values={v} onChange={setV} />}
      {hasInput ? (
        <div className="two">
          <div className="stack" style={{ gap: '.6rem', alignContent: 'start' }}>
            <div className="row">
              <label className="grow" htmlFor="t-in" style={{ fontWeight: 560 }}>
                Your text
              </label>
              <button className="btn mini" onClick={() => e.input && setText(e.input.sample)}>
                Try an example
              </button>
              <button className="btn mini" disabled={!text} onClick={() => setText('')}>
                Clear
              </button>
            </div>
            <textarea
              id="t-in"
              className={`in${mono}`}
              value={text}
              spellCheck={!e.mono}
              placeholder={(e.input && e.input.placeholder) || 'Type or paste here'}
              onChange={(x) => setText(x.target.value)}
            />
            {e.options && <OptionFields options={e.options} values={v} onChange={setV} />}
          </div>
          {result}
        </div>
      ) : (
        result
      )}
      <Problem>{bad}</Problem>
    </div>
  );
}
