'use client';
import { useEffect, useState } from 'react';
import { calcEngines } from '@/engines/calc';
import { defaults, type Values } from '@/engines/options';
import { Answers, errorText, OptionFields, Problem } from '../ui';

export default function CalcRunner({ slug }: { slug: string }) {
  const e = calcEngines[slug],
    [v, setV] = useState<Values>(() => defaults(e.options));
  // Today is filled in after loading, because the page itself is built ahead of time.
  useEffect(() => {
    const d = new Date();
    setV((x) =>
      x.on === 'today'
        ? {
            ...x,
            on: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
          }
        : x,
    );
  }, []);
  let rows: [string, string][] = [],
    bad = '';
  if (v.on !== 'today')
    try {
      rows = e.run(v);
    } catch (x) {
      bad = errorText(x);
    }
  return (
    <div className="stack">
      <OptionFields options={e.options} values={v} onChange={setV} />
      {rows.length > 0 && <Answers rows={rows} />}
      <Problem>{bad}</Problem>
      <p className="muted small">{e.formula}</p>
    </div>
  );
}
