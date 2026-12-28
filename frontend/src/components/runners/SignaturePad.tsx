'use client';
import { useEffect, useRef, useState } from 'react';

/** Cuts away the empty space around a drawing. */
function trim(c: HTMLCanvasElement): string {
  const { width: w, height: h } = c,
    d = c.getContext('2d')!.getImageData(0, 0, w, h).data;
  let [l, t, r, b] = [w, h, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 8) {
        l = Math.min(l, x);
        r = Math.max(r, x);
        t = Math.min(t, y);
        b = Math.max(b, y);
      }
  if (r < l) return '';
  const o = Object.assign(document.createElement('canvas'), { width: r - l + 9, height: b - t + 9 });
  o.getContext('2d')!.drawImage(c, 4 - l, 4 - t);
  return o.toDataURL('image/png');
}
export default function SignaturePad({
  onDone,
  onClose,
}: {
  onDone: (src: string) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null),
    pad = useRef<HTMLCanvasElement>(null),
    last = useRef<[number, number] | null>(null);
  const [mode, setMode] = useState<'draw' | 'type'>('draw'),
    [name, setName] = useState(''),
    [ink, setInk] = useState('#12306b'),
    [bad, setBad] = useState('');
  useEffect(() => {
    box.current?.showModal();
  }, []);
  useEffect(() => {
    const c = pad.current;
    if (c) {
      c.width = c.clientWidth * 2;
      c.height = c.clientHeight * 2;
    }
  }, [mode]);
  const pos = (e: React.PointerEvent): [number, number] => {
    const r = pad.current!.getBoundingClientRect();
    return [(e.clientX - r.left) * 2, (e.clientY - r.top) * 2];
  };
  const line = (e: React.PointerEvent) => {
    if (!last.current) return;
    const g = pad.current!.getContext('2d')!,
      p = pos(e);
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(...last.current);
    g.lineTo(...p);
    g.stroke();
    last.current = p;
  };
  const done = () => {
    let c = pad.current;
    if (mode === 'type') {
      c = Object.assign(document.createElement('canvas'), { width: 1400, height: 300 });
      const g = c.getContext('2d')!;
      g.font = 'italic 120px "Segoe Script", "Snell Roundhand", "Brush Script MT", cursive';
      g.fillStyle = ink;
      g.textBaseline = 'middle';
      g.fillText(name, 20, 150, 1360);
    }
    const src = c ? trim(c) : '';
    if (src) onDone(src);
    else setBad(mode === 'draw' ? 'Draw your signature in the box first.' : 'Type your name first.');
  };
  return (
    <dialog ref={box} aria-label="Your signature" onClose={onClose}>
      <div className="stack">
        <div className="row">
          <h3 className="grow">Your signature</h3>
          {(['draw', 'type'] as const).map((m) => (
            <button
              key={m}
              className="btn mini"
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m);
                setBad('');
              }}
            >
              {m === 'draw' ? 'Draw' : 'Type'}
            </button>
          ))}
          <input
            type="color"
            className="in"
            style={{ minHeight: 34, width: 48 }}
            value={ink}
            aria-label="Ink colour"
            onChange={(e) => setInk(e.target.value)}
          />
        </div>
        {mode === 'draw' ? (
          <canvas
            ref={pad}
            className="pad"
            aria-label="Signature area"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              last.current = pos(e);
              line(e);
            }}
            onPointerMove={line}
            onPointerUp={() => {
              last.current = null;
            }}
            onPointerCancel={() => {
              last.current = null;
            }}
          />
        ) : (
          <label className="field">
            <span className="lab">Your name</span>
            <input className="in" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        {bad && (
          <p role="alert" style={{ color: 'var(--bad)' }}>
            {bad}
          </p>
        )}
        <div className="row">
          <button className="btn main" onClick={done}>
            Use this signature
          </button>
          {mode === 'draw' && (
            <button
              className="btn"
              onClick={() => {
                const c = pad.current!;
                c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
              }}
            >
              Clear
            </button>
          )}
          <button className="btn" onClick={() => box.current?.close()}>
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}
