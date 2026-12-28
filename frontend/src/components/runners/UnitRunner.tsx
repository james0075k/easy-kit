'use client';
import { useState } from 'react';
import { convertUnit, formatNumber, unitGroups } from '@/engines/units';
import { Icon } from '../Icon';
import { Copy } from '../ui';

export default function UnitRunner({ slug }: { slug: string }) {
  const g = unitGroups[slug],
    [n, setN] = useState('1'),
    [a, setA] = useState(g.from),
    [b, setB] = useState(g.to);
  const find = (id: string) => g.units.find((u) => u[0] === id)!,
    value = n.trim() === '' ? NaN : Number(n);
  const res = formatNumber(convertUnit(value, find(a), find(b)));
  const pick = (id: string, label: string, v: string, set: (s: string) => void) => (
    <>
      <label className="sr" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="in" value={v} onChange={(e) => set(e.target.value)}>
        {g.units.map(([u, name]) => (
          <option key={u} value={u}>
            {name} ({u})
          </option>
        ))}
      </select>
    </>
  );
  return (
    <div className="stack">
      <div className="swap">
        <div className="stack" style={{ gap: '.5rem' }}>
          <label className="field">
            <span className="lab">From</span>
            <input
              className="in"
              type="number"
              step="any"
              inputMode="decimal"
              value={n}
              onChange={(e) => setN(e.target.value)}
            />
          </label>
          {pick('u-a', 'Convert from', a, setA)}
        </div>
        <button
          className="btn sq"
          aria-label="Swap units"
          onClick={() => {
            setA(b);
            setB(a);
          }}
        >
          <Icon name="arrow-left-right" />
        </button>
        <div className="stack" style={{ gap: '.5rem' }}>
          <div className="field">
            <span className="lab row">
              <span className="grow">To</span>
            </span>
            <output
              className="in"
              aria-live="polite"
              style={{ fontWeight: 640, display: 'block', overflowWrap: 'anywhere' }}
            >
              {res}
            </output>
          </div>
          {pick('u-b', 'Convert to', b, setB)}
        </div>
      </div>
      <div className="row">
        <p className="grow">
          {Number.isFinite(value)
            ? `${formatNumber(value)} ${a} = ${res} ${b}`
            : 'Enter a number to convert.'}
        </p>
        <Copy text={res} label="Copy result" />
      </div>
      <div className="scroll">
        <table className="table">
          <thead>
            <tr>
              <th>All units</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>
            {g.units
              .filter((u) => u[0] !== a)
              .map((u) => (
                <tr key={u[0]}>
                  <td>
                    {u[1]} ({u[0]})
                  </td>
                  <td>{formatNumber(convertUnit(value, find(a), u))}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
