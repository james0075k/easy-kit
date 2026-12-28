'use client';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useCallback, useEffect, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react';
import { drawPage, view } from '@/engines/files/pdf-core';
import { editors, readFields, type Field, type Obj, type ObjType } from '@/engines/files/pdf-edit';
import { baseName, type Output } from '@/lib/files';
import { Icon } from '../Icon';
import { DropZone, errorText, explain, Problem, Progress, Results } from '../ui';
import FindPanel, { type Match } from './FindPanel';
import SignaturePad from './SignaturePad';

type Tool = ObjType | 'select';
const labels: Record<Tool, [string, string]> = {
  select: ['Move', 'mouse-pointer-2'],
  text: ['Text', 'type'],
  image: ['Picture', 'image'],
  highlight: ['Highlight', 'highlighter'],
  rect: ['Box', 'square'],
  ellipse: ['Circle', 'circle'],
  line: ['Line', 'minus'],
  draw: ['Draw', 'pencil'],
  redact: ['Black out', 'eraser'],
  crop: ['Crop area', 'crop'],
  field: ['Text field', 'text-cursor-input'],
  tick: ['Checkbox', 'square-check'],
};
let next = 1;

export default function EditorRunner({ slug }: { slug: string }) {
  const e = editors[slug],
    sheet = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    pick = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null),
    [doc, setDoc] = useState<PDFDocumentProxy | null>(null),
    [page, setPage] = useState(0),
    [size, setSize] = useState({ w: 0, h: 0 }),
    [zoom, setZoom] = useState(1);
  const [objs, setObjs] = useState<Obj[]>([]),
    [past, setPast] = useState<Obj[][]>([]),
    [sel, setSel] = useState(0),
    [tool, setTool] = useState<Tool>(e.tools[0]),
    [color, setColor] = useState(e.color ?? '#14342c'),
    [fs, setFs] = useState(14);
  const [fields, setFields] = useState<Field[]>([]),
    [flat, setFlat] = useState(false),
    [all, setAll] = useState(true),
    [sign, setSign] = useState(false),
    [hits, setHits] = useState<Match[]>([]),
    [near, setNear] = useState<Match | null>(null);
  const [busy, setBusy] = useState(''),
    [bad, setBad] = useState<ReactNode>(''),
    [out, setOut] = useState<Output[] | null>(null);
  useEffect(
    () => () => {
      void doc?.loadingTask.destroy();
    },
    [doc],
  );
  useEffect(() => {
    if (!doc || !canvas.current) return;
    let on = true;
    void (async () => {
      const p = await doc.getPage(page + 1),
        vp = p.getViewport({ scale: 1 });
      if (!on) return;
      const room = (sheet.current?.parentElement?.clientWidth ?? 800) - 32,
        z = Math.min(1.6, room / vp.width);
      setSize({ w: vp.width, h: vp.height });
      setZoom(z);
      const c = await drawPage(p, z * Math.min(2, devicePixelRatio));
      if (on && canvas.current) {
        canvas.current.width = c.width;
        canvas.current.height = c.height;
        canvas.current.getContext('2d')!.drawImage(c, 0, 0);
      }
    })().catch((x) => {
      if (on) setBad(errorText(x));
    });
    return () => {
      on = false;
    };
  }, [doc, page]);
  // Brings the chosen match into view inside the page area, once its page is there.
  useEffect(() => {
    const desk = sheet.current?.parentElement;
    if (!near || near.page !== page || !desk || !size.h) return;
    const [x, y] = near.boxes[0];
    desk.scrollTo({ left: x * zoom - desk.clientWidth / 3, top: y * zoom - desk.clientHeight / 3 });
  }, [near, page, zoom, size]);
  const change = useCallback(
    (f: (l: Obj[]) => Obj[], keep = true) =>
      setObjs((l) => {
        if (keep) setPast((p) => [...p.slice(-40), l]);
        return f(l);
      }),
    [],
  );
  const patch = (id: number, o: Partial<Obj>, keep = false) =>
    change((l) => l.map((x) => (x.id === id ? { ...x, ...o } : x)), keep);
  const drop = useCallback(() => {
    change((l) => l.filter((x) => x.id !== sel));
    setSel(0);
  }, [change, sel]);
  const undo = () => {
    const l = past[past.length - 1];
    if (l) {
      setObjs(l);
      setPast(past.slice(0, -1));
      setSel(0);
    }
  };
  useEffect(() => {
    const key = (k: KeyboardEvent) => {
      if (!sel || /^(INPUT|TEXTAREA|SELECT)$/.test((k.target as HTMLElement).tagName)) return;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k.key];
      if (k.key === 'Delete' || k.key === 'Backspace') {
        k.preventDefault();
        drop();
      } else if (d) {
        k.preventDefault();
        const m = k.shiftKey ? 10 : 1;
        change((l) =>
          l.map((x) =>
            x.id === sel
              ? {
                  ...x,
                  x: x.x + d[0] * m,
                  y: x.y + d[1] * m,
                  points: x.points?.map(([a, b]) => [a + d[0] * m, b + d[1] * m]),
                }
              : x,
          ),
        );
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [sel, drop, change]);

  async function open([f]: File[]) {
    setBad('');
    setBusy('Opening your PDF');
    try {
      const d = await view(f);
      if (e.form) setFields(await readFields(f));
      setFile(f);
      setDoc(d);
      setPage(0);
      setObjs([]);
      setPast([]);
      setHits([]);
      setNear(null);
      if (e.sign) setSign(true);
    } catch (x) {
      setBad(explain(x, [f]));
    } finally {
      setBusy('');
    }
  }
  const at = (ev: PE): [number, number] => {
    const r = sheet.current!.getBoundingClientRect();
    return [(ev.clientX - r.left) / zoom, (ev.clientY - r.top) / zoom];
  };
  /** Follows the pointer until it is let go. */
  const follow = (ev: PE, moving: (x: number, y: number) => void, end?: () => void) => {
    const el = sheet.current!;
    el.setPointerCapture(ev.pointerId);
    const m = (k: PointerEvent) => {
      const r = el.getBoundingClientRect();
      moving((k.clientX - r.left) / zoom, (k.clientY - r.top) / zoom);
    };
    const u = () => {
      el.removeEventListener('pointermove', m);
      el.removeEventListener('pointerup', u);
      el.removeEventListener('pointercancel', u);
      end?.();
    };
    el.addEventListener('pointermove', m);
    el.addEventListener('pointerup', u);
    el.addEventListener('pointercancel', u);
  };
  function press(ev: PE) {
    if (ev.button) return;
    if (tool === 'select' || tool === 'image') {
      setSel(0);
      return;
    }
    ev.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    const [x, y] = at(ev),
      id = next++,
      base: Obj = { id, page, type: tool, x, y, w: 1, h: 1, color: tool === 'redact' ? '#000000' : color };
    if (tool === 'text') {
      change((l) => [...l, { ...base, y: y - fs * 0.6, w: 180, h: fs * 1.2, size: fs, text: '' }]);
      setSel(id);
      setTool('select');
      return;
    }
    if (tool === 'tick') {
      change((l) => [...l, { ...base, x: x - 7, y: y - 7, w: 14, h: 14, name: `checkbox_${id}` }]);
      setSel(id);
      return;
    }
    const free = tool === 'draw' || tool === 'line';
    change((l) => [
      ...(tool === 'crop' ? l.filter((o) => o.type !== 'crop') : l),
      free
        ? { ...base, points: [[x, y]], width: 2 }
        : { ...base, ...(tool === 'field' ? { name: `field_${id}`, size: 12 } : {}) },
    ]);
    setSel(id);
    follow(
      ev,
      (a, b) => {
        a = Math.min(size.w, Math.max(0, a));
        b = Math.min(size.h, Math.max(0, b));
        setObjs((l) =>
          l.map((o) =>
            o.id !== id
              ? o
              : free
                ? {
                    ...o,
                    points:
                      tool === 'line'
                        ? [
                            [x, y],
                            [a, b],
                          ]
                        : [...o.points!, [a, b]],
                  }
                : { ...o, x: Math.min(x, a), y: Math.min(y, b), w: Math.abs(a - x), h: Math.abs(b - y) },
          ),
        );
      },
      () =>
        setObjs((l) =>
          l.flatMap((o) => {
            if (o.id !== id) return [o];
            if (free) {
              if (o.points!.length < 2) return [];
              const xs = o.points!.map((p) => p[0]),
                ys = o.points!.map((p) => p[1]);
              return [
                {
                  ...o,
                  x: Math.min(...xs),
                  y: Math.min(...ys),
                  w: Math.max(...xs) - Math.min(...xs),
                  h: Math.max(...ys) - Math.min(...ys),
                },
              ];
            }
            return o.w < 4 || o.h < 4 ? [] : [o];
          }),
        ),
    );
  }
  function grab(ev: PE, o: Obj) {
    if (tool !== 'select' && o.type !== 'crop') return;
    ev.stopPropagation();
    setSel(o.id);
    if ((ev.target as HTMLElement).tagName === 'TEXTAREA' && sel === o.id) return;
    const [sx, sy] = at(ev);
    let saved = false;
    follow(ev, (x, y) => {
      const dx = x - sx,
        dy = y - sy;
      if (!saved && Math.hypot(dx, dy) < 2) return;
      if (!saved) {
        saved = true;
        setPast((p) => [...p.slice(-40), objs]);
      }
      patch(o.id, { x: o.x + dx, y: o.y + dy, points: o.points?.map(([a, b]) => [a + dx, b + dy]) });
    });
  }
  function stretch(ev: PE, o: Obj) {
    ev.stopPropagation();
    ev.preventDefault();
    setPast((p) => [...p, objs]);
    follow(ev, (x, y) => {
      const w = Math.max(8, x - o.x),
        h = Math.max(8, y - o.y);
      patch(o.id, o.type === 'image' ? { w, h: (w * o.h) / o.w } : o.type === 'text' ? { w } : { w, h });
    });
  }
  async function addPicture(src: string) {
    const i = new Image();
    i.src = src;
    await i.decode();
    const w = Math.min(e.sign ? 170 : 240, size.w * 0.6),
      id = next++;
    change((l) => [
      ...l,
      {
        id,
        page,
        type: 'image',
        src,
        w,
        h: (w * i.naturalHeight) / i.naturalWidth,
        x: (size.w - w) / 2,
        y: size.h * (e.sign ? 0.7 : 0.35),
        color,
      },
    ]);
    setSel(id);
    setTool('select');
  }
  async function go() {
    setBad('');
    setBusy('Saving your PDF');
    try {
      setOut([
        {
          name: `${baseName(file!.name)}-${e.suffix}.pdf`,
          blob: await e.run(
            file!,
            [
              ...objs.filter((o) => o.type !== 'text' || o.text?.trim()),
              ...hits
                .filter((m) => m.on)
                .flatMap((m) =>
                  m.boxes.map(([x, y, r, b]): Obj => ({
                    id: 0,
                    page: m.page,
                    type: 'redact',
                    x,
                    y,
                    w: r - x,
                    h: b - y,
                    color: '#000000',
                  })),
                ),
            ],
            { fields, flat, all },
          ),
        },
      ]);
    } catch (x) {
      setBad(errorText(x));
    } finally {
      setBusy('');
    }
  }
  const reset = () => {
    setOut(null);
    setDoc(null);
    setFile(null);
    setObjs([]);
    setHits([]);
    setNear(null);
    setSel(0);
  };
  if (out) return <Results files={out} onReset={reset} onBack={() => setOut(null)} />;
  if (!doc)
    return (
      <div className="stack">
        {busy ? (
          <Progress value={-1} label={busy} />
        ) : (
          <DropZone accept=".pdf,application/pdf" noun="PDF" onFiles={(f) => void open(f)} />
        )}
        <Problem>{bad}</Problem>
      </div>
    );
  const cur = objs.find((o) => o.id === sel);
  return (
    <div className="stack">
      {e.find && (
        <FindPanel
          doc={doc}
          file={file!}
          matches={hits}
          onChange={setHits}
          onShow={(m) => {
            setPage(m.page);
            setSel(0);
            setNear(m);
          }}
        />
      )}
      <div className="toolbar" role="toolbar" aria-label="Editing tools">
        {e.tools.map((t) => (
          <button
            key={t}
            className="btn mini"
            aria-pressed={tool === t}
            onClick={() => {
              setTool(t);
              if (t === 'image') pick.current?.click();
            }}
          >
            <Icon name={labels[t][1]} />
            {labels[t][0]}
          </button>
        ))}
        {e.sign && (
          <button className="btn mini" onClick={() => setSign(true)}>
            <Icon name="signature" />
            New signature
          </button>
        )}
        {e.color && (
          <>
            <span className="sep" />
            <input
              type="color"
              className="in"
              style={{ width: 48 }}
              value={cur?.color ?? color}
              aria-label="Colour"
              onChange={(x) => {
                setColor(x.target.value);
                if (cur) patch(cur.id, { color: x.target.value });
              }}
            />
            <label className="row small">
              Size{' '}
              <input
                type="number"
                className="in"
                style={{ width: 74, padding: '.2rem .5rem' }}
                min={6}
                max={144}
                value={cur?.size ?? fs}
                onChange={(x) => {
                  const n = Math.min(144, Math.max(1, Number(x.target.value) || 1));
                  setFs(n);
                  if (cur?.type === 'text')
                    patch(cur.id, { size: n, h: n * 1.2 * (cur.text ?? '').split('\n').length });
                }}
              />
            </label>
          </>
        )}
        <span className="sep" />
        <button className="btn mini sq" aria-label="Undo" disabled={!past.length} onClick={undo}>
          <Icon name="undo-2" />
        </button>
        <button className="btn mini sq" aria-label="Delete the chosen item" disabled={!cur} onClick={drop}>
          <Icon name="trash-2" />
        </button>
        <input
          ref={pick}
          type="file"
          accept="image/*"
          hidden
          onChange={(x) => {
            const f = x.target.files?.[0];
            x.target.value = '';
            if (f) void addPicture(URL.createObjectURL(f)).catch((k) => setBad(errorText(k)));
          }}
        />
      </div>
      <p className="muted small">{e.help}</p>
      {cur?.name !== undefined && (
        <label className="field">
          <span className="lab">Field name</span>
          <input className="in" value={cur.name} onChange={(x) => patch(cur.id, { name: x.target.value })} />
        </label>
      )}
      {e.form && fields.length > 0 && (
        <fieldset className="glass" style={{ padding: '1rem', boxShadow: 'none' }}>
          <legend className="sr">Form fields</legend>
          <div className="opts">
            {fields.map((f, i) => {
              const set = (value: string | boolean) =>
                setFields((l) => l.map((x, j) => (j === i ? { ...x, value } : x)));
              return f.kind === 'check' ? (
                <label key={f.name} className="check">
                  <input type="checkbox" checked={!!f.value} onChange={(x) => set(x.target.checked)} />
                  {f.name}
                </label>
              ) : (
                <label key={f.name} className="field">
                  <span className="lab">{f.name}</span>
                  {f.kind === 'choice' ? (
                    <select className="in" value={String(f.value)} onChange={(x) => set(x.target.value)}>
                      <option value="">Not set</option>
                      {f.choices!.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  ) : (
                    <input className="in" value={String(f.value)} onChange={(x) => set(x.target.value)} />
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      <div className="row" style={{ justifyContent: 'center' }}>
        <button
          className="btn mini sq"
          aria-label="Previous page"
          disabled={!page}
          onClick={() => {
            setPage(page - 1);
            setSel(0);
          }}
        >
          <Icon name="arrow-left" />
        </button>
        <span className="small">
          Page {page + 1} of {doc.numPages}
        </span>
        <button
          className="btn mini sq"
          aria-label="Next page"
          disabled={page + 1 >= doc.numPages}
          onClick={() => {
            setPage(page + 1);
            setSel(0);
          }}
        >
          <Icon name="arrow-right" />
        </button>
      </div>
      <div className="desk">
        <div
          ref={sheet}
          className="sheet"
          style={{
            width: size.w * zoom || undefined,
            height: size.h * zoom || undefined,
            cursor: tool === 'select' ? 'default' : 'crosshair',
          }}
          onPointerDown={press}
        >
          <canvas ref={canvas} style={{ width: '100%', height: '100%' }} />
          {hits
            .filter((m) => m.page === page)
            .flatMap((m) =>
              m.boxes.map(([x, y, r, b], i) => (
                <span
                  key={`${m.id}-${i}`}
                  className={`hit${m.on ? ' on' : ''}`}
                  style={{ left: x * zoom, top: y * zoom, width: (r - x) * zoom, height: (b - y) * zoom }}
                />
              )),
            )}
          {objs
            .filter((o) => o.page === page || (o.type === 'crop' && all))
            .map((o) => {
              const s = {
                left: o.x * zoom,
                top: o.y * zoom,
                width: o.w * zoom,
                height: o.h * zoom,
                pointerEvents: tool === 'select' || o.type === 'crop' ? ('auto' as const) : ('none' as const),
              };
              const look =
                o.type === 'highlight'
                  ? { background: o.color, opacity: 0.4 }
                  : o.type === 'redact'
                    ? { background: '#000' }
                    : o.type === 'rect'
                      ? { border: `${2 * zoom}px solid ${o.color}` }
                      : o.type === 'ellipse'
                        ? { border: `${2 * zoom}px solid ${o.color}`, borderRadius: '50%' }
                        : o.type === 'crop'
                          ? { boxShadow: '0 0 0 9999px rgb(0 0 0 / .45)', outline: '2px solid #1a73e8' }
                          : o.type === 'field' || o.type === 'tick'
                            ? { background: 'rgb(26 115 232 / .15)', border: '1px solid #1a73e8' }
                            : {};
              return (
                <div
                  key={o.id}
                  className={`obj${o.id === sel ? ' sel' : ''}`}
                  style={{ ...s, ...look }}
                  onPointerDown={(ev) => grab(ev, o)}
                >
                  {o.type === 'text' && (
                    <textarea
                      aria-label="Text on the page"
                      autoFocus={o.id === sel && !o.text}
                      value={o.text}
                      placeholder="Type here"
                      style={{ fontSize: o.size! * zoom, color: o.color }}
                      onChange={(x) =>
                        patch(o.id, {
                          text: x.target.value,
                          h: o.size! * 1.2 * x.target.value.split('\n').length,
                          w: Math.max(o.w, (x.target.scrollWidth + 6) / zoom),
                        })
                      }
                    />
                  )}
                  {o.type === 'image' && (
                    <img src={o.src} alt="" draggable={false} style={{ width: '100%', height: '100%' }} />
                  )}
                  {o.points && (
                    <svg style={{ pointerEvents: 'none' }}>
                      <polyline
                        points={o.points.map(([a, b]) => `${(a - o.x) * zoom},${(b - o.y) * zoom}`).join(' ')}
                        fill="none"
                        stroke={o.color}
                        strokeWidth={(o.width ?? 2) * zoom}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                  {o.id === sel && !o.points && (
                    <span className="grip" onPointerDown={(ev) => stretch(ev, o)} />
                  )}
                </div>
              );
            })}
        </div>
      </div>
      {slug === 'crop-pdf' && doc.numPages > 1 && (
        <label className="check">
          <input type="checkbox" checked={all} onChange={(x) => setAll(x.target.checked)} />
          Crop every page the same way
        </label>
      )}
      {e.form && (
        <label className="check">
          <input type="checkbox" checked={flat} onChange={(x) => setFlat(x.target.checked)} />
          Lock the answers so they cannot be changed
        </label>
      )}
      {busy ? (
        <Progress value={-1} label={busy} />
      ) : (
        <div className="row">
          <button className="btn main" onClick={() => void go()}>
            {e.action}
          </button>
          <button className="btn" onClick={reset}>
            Choose another PDF
          </button>
        </div>
      )}
      <Problem>{bad}</Problem>
      {sign && (
        <SignaturePad
          onClose={() => setSign(false)}
          onDone={(src) => {
            setSign(false);
            void addPicture(src);
          }}
        />
      )}
    </div>
  );
}
