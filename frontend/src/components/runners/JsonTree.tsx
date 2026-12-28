'use client';
import { useState } from 'react';
import { parseJson } from '@/engines/text/data';
import { Copy, errorText, Problem } from '../ui';
type J = ReturnType<typeof parseJson>;
const sample =
  '{\n  "shop": "Corner Tea",\n  "open": true,\n  "menu": [\n    { "name": "Masala tea", "price": 60 },\n    { "name": "Black tea", "price": 30 }\n  ]\n}';
function Node({ k, v, set, deep }: { k: string; v: J; set?: (v: J) => void; deep: number }) {
  if (v && typeof v === 'object') {
    const list = Array.isArray(v),
      e = Object.entries(v);
    return (
      <details open={deep < 2}>
        <summary>
          <span className="k">{k}</span> {list ? `[${e.length}]` : `{${e.length}}`}
        </summary>
        {e.slice(0, 500).map(([a, b]) => (
          <Node
            key={a}
            k={a}
            v={b as J}
            deep={deep + 1}
            set={
              set &&
              ((n) => {
                const c = (list ? [...v] : { ...v }) as Record<string, J>;
                c[a] = n;
                set(c as J);
              })
            }
          />
        ))}
        {e.length > 500 && <p className="muted">and {e.length - 500} more</p>}
      </details>
    );
  }
  return (
    <div className="leaf">
      <span className="k">{k}:</span>
      {!set ? (
        <span>{JSON.stringify(v)}</span>
      ) : typeof v === 'boolean' ? (
        <input type="checkbox" checked={v} aria-label={k} onChange={(e) => set(e.target.checked)} />
      ) : typeof v === 'number' ? (
        <input
          className="in"
          type="number"
          step="any"
          value={v}
          aria-label={k}
          onChange={(e) => set(Number(e.target.value))}
        />
      ) : v === null ? (
        <span>null</span>
      ) : (
        <input className="in" value={v} aria-label={k} onChange={(e) => set(e.target.value)} />
      )}
    </div>
  );
}
export default function JsonTree({ edit }: { edit: boolean }) {
  const [text, setText] = useState(sample);
  let v: J | undefined,
    bad = '';
  if (text.trim())
    try {
      v = parseJson(text);
    } catch (e) {
      bad = errorText(e);
    }
  return (
    <div className="stack">
      <div className="two">
        <div className="stack" style={{ gap: '.6rem', alignContent: 'start' }}>
          <div className="row">
            <label htmlFor="j" className="grow" style={{ fontWeight: 560 }}>
              JSON
            </label>
            <button className="btn mini" onClick={() => setText('')}>
              Clear
            </button>
            <Copy text={text} />
          </div>
          <textarea
            id="j"
            className="in mono"
            style={{ minHeight: '22rem' }}
            spellCheck={false}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <div className="stack" style={{ gap: '.6rem', alignContent: 'start' }}>
          <div className="row" style={{ minHeight: 34 }}>
            <span style={{ fontWeight: 560 }}>{edit ? 'Change values here' : 'Tree'}</span>
          </div>
          <div className="out tree" style={{ whiteSpace: 'normal' }}>
            {v !== undefined && (
              <Node
                k="root"
                v={v}
                deep={0}
                set={edit ? (n) => setText(JSON.stringify(n, null, 2)) : undefined}
              />
            )}
          </div>
        </div>
      </div>
      <Problem>{bad}</Problem>
    </div>
  );
}
