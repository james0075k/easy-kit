'use client';
import { useEffect, useRef, useState } from 'react';
import { readShot, shotsToPdf, type Shot } from '@/engines/files/scan';
import type { Output } from '@/lib/files';
import { Icon } from '../Icon';
import { errorText, Problem, Results } from '../ui';
import { Camera } from './Camera';
import { PhoneLink } from './PhoneLink';

/** `start` holds photos taken before this opened. `onPhone` hides the offer to use a phone. */
export default function Scan({ start, onPhone = false }: { start?: Blob[]; onPhone?: boolean }) {
  const [shots, setShots] = useState<Shot[]>([]),
    [grey, setGrey] = useState(true),
    [computer, setComputer] = useState(false),
    [linked, setLinked] = useState(false),
    [bad, setBad] = useState(''),
    [out, setOut] = useState<Output[] | null>(null),
    offer = useRef<HTMLButtonElement>(null),
    opened = useRef(false);
  const add = (s: Shot) => setShots((l) => [...l, s]);
  useEffect(() => {
    setComputer(!onPhone && matchMedia('(hover: hover) and (pointer: fine)').matches);
    if (opened.current) return;
    opened.current = true;
    void (async () => {
      for (const b of start ?? []) add(await readShot(b, true));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function go() {
    try {
      const blob = await shotsToPdf(shots);
      setLinked(false);
      setOut([{ name: 'scan.pdf', blob }]);
    } catch (e) {
      setBad(errorText(e));
    }
  }
  if (out)
    return (
      <Results
        files={out}
        onReset={() => {
          setOut(null);
          setShots([]);
        }}
      />
    );
  return (
    <div className="stack">
      <Camera next={shots.length + 1} grey={grey} onShot={add}>
        {computer && !linked && (
          <button ref={offer} className="btn" onClick={() => setLinked(true)}>
            <Icon name="smartphone" />
            Use your phone
          </button>
        )}
      </Camera>
      {linked && (
        <PhoneLink
          onPhoto={async (b) => {
            try {
              add(await readShot(b, grey));
              return true;
            } catch {
              return false;
            }
          }}
          onClose={() => {
            setLinked(false);
            requestAnimationFrame(() => offer.current?.focus());
          }}
        />
      )}
      <label className="check">
        <input type="checkbox" checked={grey} onChange={(e) => setGrey(e.target.checked)} />
        Clean up as a black and white document
      </label>
      {shots.length > 0 && (
        <>
          <ul className="pages">
            {shots.map((s, i) => (
              <li key={s.url} className="page">
                <div className="paper">
                  <img src={s.url} alt={`Page ${i + 1}`} style={{ maxHeight: 180 }} />
                </div>
                <div className="row">
                  <span>Page {i + 1}</span>
                  <button
                    className="btn mini sq"
                    aria-label={`Delete page ${i + 1}`}
                    onClick={() => setShots((l) => l.filter((x) => x !== s))}
                  >
                    <Icon name="trash-2" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="row">
            <button className="btn main" onClick={() => void go()}>
              Save as PDF
            </button>
          </div>
        </>
      )}
      <Problem>{bad}</Problem>
    </div>
  );
}
