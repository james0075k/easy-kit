'use client';
import { useEffect, useRef, useState } from 'react';
import { encode } from '@/engines/files/image';
import { pictureCanvas } from '@/engines/files/pdf-core';
import { baseName, type Output } from '@/lib/files';
import { DropZone, errorText, Problem, Results } from '../ui';

type Box = { x: number; y: number; w: number; h: number };
const ratios: [string, string, number][] = [
  ['free', 'Any shape', 0],
  ['1', 'Square 1:1', 1],
  ['4:3', 'Photo 4:3', 4 / 3],
  ['16:9', 'Wide 16:9', 16 / 9],
  ['4:5', 'Portrait 4:5', 4 / 5],
  ['9:16', 'Story 9:16', 9 / 16],
];
export default function CropRunner() {
  const [file, setFile] = useState<File | null>(null),
    [src, setSrc] = useState<HTMLCanvasElement | null>(null),
    [b, setB] = useState<Box>({ x: 0, y: 0, w: 1, h: 1 }),
    [ratio, setRatio] = useState(0),
    [bad, setBad] = useState(''),
    [out, setOut] = useState<Output[] | null>(null);
  const view = useRef<HTMLCanvasElement>(null),
    sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = view.current;
    if (src && c) {
      c.width = src.width;
      c.height = src.height;
      c.getContext('2d')!.drawImage(src, 0, 0);
    }
  }, [src]);
  const fit = (r: number, W: number, H: number): Box => {
    let w = W * 0.8,
      h = H * 0.8;
    if (r) {
      if (w / h > r) w = h * r;
      else h = w / r;
    }
    return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w: Math.round(w), h: Math.round(h) };
  };
  async function open([f]: File[]) {
    setBad('');
    try {
      const c = await pictureCanvas(f);
      setFile(f);
      setSrc(c);
      setB(fit(ratio, c.width, c.height));
    } catch (e) {
      setBad(errorText(e));
    }
  }
  function press(e: React.PointerEvent, how: 'new' | 'move' | 'size') {
    if (!src) return;
    e.stopPropagation();
    e.preventDefault();
    const el = sheet.current!,
      r = el.getBoundingClientRect(),
      k = src.width / r.width,
      at = (p: { clientX: number; clientY: number }) => [
        Math.min(src.width, Math.max(0, (p.clientX - r.left) * k)),
        Math.min(src.height, Math.max(0, (p.clientY - r.top) * k)),
      ];
    const [sx, sy] = at(e),
      s = b;
    el.setPointerCapture(e.pointerId);
    const m = (p: PointerEvent) => {
      const [x, y] = at(p);
      if (how === 'move')
        return setB({
          ...s,
          x: Math.round(Math.min(src.width - s.w, Math.max(0, s.x + x - sx))),
          y: Math.round(Math.min(src.height - s.h, Math.max(0, s.y + y - sy))),
        });
      const ox = how === 'new' ? sx : s.x,
        oy = how === 'new' ? sy : s.y;
      let w = Math.abs(x - ox),
        h = Math.abs(y - oy);
      if (ratio) {
        if (w / h > ratio) w = h * ratio;
        else h = w / ratio;
      }
      if (w > 3 && h > 3)
        setB({
          x: Math.round(x < ox ? ox - w : ox),
          y: Math.round(y < oy ? oy - h : oy),
          w: Math.round(w),
          h: Math.round(h),
        });
    };
    const u = () => {
      el.removeEventListener('pointermove', m);
      el.removeEventListener('pointerup', u);
      el.removeEventListener('pointercancel', u);
    };
    el.addEventListener('pointermove', m);
    el.addEventListener('pointerup', u);
    el.addEventListener('pointercancel', u);
  }
  async function go() {
    try {
      const x = Math.max(0, b.x),
        y = Math.max(0, b.y),
        w = Math.max(1, Math.min(b.w, src!.width - x)),
        h = Math.max(1, Math.min(b.h, src!.height - y)),
        c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      c.getContext('2d')!.drawImage(src!, x, y, w, h, 0, 0, w, h);
      const t = file!.type === 'image/jpeg' ? 'jpeg' : file!.type === 'image/webp' ? 'webp' : 'png';
      setOut([
        {
          name: `${baseName(file!.name)}-cropped.${t === 'jpeg' ? 'jpg' : t}`,
          blob: await encode(c, t, { quality: 94 }),
        },
      ]);
    } catch (e) {
      setBad(errorText(e));
    }
  }
  if (out)
    return (
      <Results
        files={out}
        onBack={() => setOut(null)}
        onReset={() => {
          setOut(null);
          setSrc(null);
        }}
      />
    );
  if (!src)
    return (
      <div className="stack">
        <DropZone accept="image/*" noun="picture" onFiles={(f) => void open(f)} />
        <Problem>{bad}</Problem>
      </div>
    );
  const pc = (n: number, of: number) => `${(n / of) * 100}%`;
  return (
    <div className="stack">
      <div className="opts">
        <label className="field">
          <span className="lab">Shape</span>
          <select
            className="in"
            onChange={(e) => {
              const r = ratios.find((x) => x[0] === e.target.value)![2];
              setRatio(r);
              setB(fit(r, src.width, src.height));
            }}
          >
            {ratios.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        {(['x', 'y', 'w', 'h'] as const).map((k) => (
          <label key={k} className="field">
            <span className="lab">{{ x: 'Left', y: 'Top', w: 'Width', h: 'Height' }[k]}</span>
            <input
              className="in"
              type="number"
              min={0}
              value={b[k]}
              onChange={(e) => {
                const n = Math.max(k === 'w' || k === 'h' ? 1 : 0, Math.round(Number(e.target.value) || 0));
                setB({
                  ...b,
                  [k]: n,
                  ...(ratio && k === 'w'
                    ? { h: Math.round(n / ratio) }
                    : ratio && k === 'h'
                      ? { w: Math.round(n * ratio) }
                      : {}),
                });
              }}
            />
          </label>
        ))}
      </div>
      <div className="desk">
        <div
          ref={sheet}
          className="sheet"
          style={{
            cursor: 'crosshair',
            overflow: 'hidden',
            width: `min(100%, ${src.width}px, ${(62 * src.width) / src.height}vh)`,
            background: 'none',
          }}
          onPointerDown={(e) => press(e, 'new')}
        >
          <canvas ref={view} style={{ width: '100%', height: 'auto' }} />
          <div
            className="obj sel"
            style={{
              left: pc(b.x, src.width),
              top: pc(b.y, src.height),
              width: pc(b.w, src.width),
              height: pc(b.h, src.height),
              boxShadow: '0 0 0 9999px rgb(0 0 0 / .5)',
            }}
            onPointerDown={(e) => press(e, 'move')}
          >
            <span className="grip" style={{ right: 0, bottom: 0 }} onPointerDown={(e) => press(e, 'size')} />
          </div>
        </div>
      </div>
      <div className="row">
        <button className="btn main" onClick={() => void go()}>
          Crop picture
        </button>
        <button className="btn" onClick={() => setSrc(null)}>
          Choose another picture
        </button>
        <span className="muted">
          {b.w} × {b.h} pixels
        </span>
      </div>
      <Problem>{bad}</Problem>
    </div>
  );
}
