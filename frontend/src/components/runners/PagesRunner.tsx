'use client';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { copyPages, drawPage, load, parseRanges, save, view } from '@/engines/files/pdf-core';
import { UserError } from '@/engines/options';
import { baseName, type Output } from '@/lib/files';
import { Icon } from '../Icon';
import { doing, DropZone, errorText, explain, Problem, Progress, Results } from '../ui';

interface Page {
  id: number;
  at: number;
  turn: number;
  on: boolean;
}
function Thumb({ doc, at, turn }: { doc: PDFDocumentProxy; at: number; turn: number }) {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = c.current!;
    let done = false;
    const io = new IntersectionObserver(
      async ([e]) => {
        if (!e.isIntersecting || done) return;
        done = true;
        io.disconnect();
        try {
          const p = await doc.getPage(at + 1),
            vp = p.getViewport({ scale: 1 });
          await drawPage(p, 300 / Math.max(vp.width, vp.height), el);
        } catch {
          /* the file was closed */
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [doc, at]);
  return (
    <canvas
      ref={c}
      width={106}
      height={150}
      style={{ rotate: `${turn}deg`, scale: turn % 180 ? '.72' : '1' }}
    />
  );
}
const text: Record<string, { help: string; action: string; suffix: string }> = {
  'remove-pages': {
    help: 'Click the pages you want to remove.',
    action: 'Remove pages',
    suffix: 'pages-removed',
  },
  'extract-pages': {
    help: 'Click the pages you want to keep.',
    action: 'Extract pages',
    suffix: 'extracted',
  },
  'organize-pdf': {
    help: 'Drag pages to move them, or use the arrows.',
    action: 'Save PDF',
    suffix: 'organized',
  },
  'rotate-pdf': {
    help: 'Turn single pages, or turn them all at once.',
    action: 'Save PDF',
    suffix: 'rotated',
  },
};
export default function PagesRunner({ slug }: { slug: string }) {
  const t = text[slug],
    pick = slug === 'remove-pages' || slug === 'extract-pages',
    sort = slug === 'organize-pdf';
  const [file, setFile] = useState<File | null>(null),
    [doc, setDoc] = useState<PDFDocumentProxy | null>(null),
    [pages, setPages] = useState<Page[]>([]),
    [range, setRange] = useState('');
  const [bad, setBad] = useState<ReactNode>(''),
    [busy, setBusy] = useState(false),
    [out, setOut] = useState<Output[] | null>(null),
    [drag, setDrag] = useState(-1);
  useEffect(
    () => () => {
      void doc?.loadingTask.destroy();
    },
    [doc],
  );
  async function open([f]: File[]) {
    setBad('');
    setBusy(true);
    try {
      const d = await view(f);
      setFile(f);
      setDoc(d);
      setPages(Array.from({ length: d.numPages }, (_, i) => ({ id: i, at: i, turn: 0, on: false })));
    } catch (e) {
      setBad(explain(e, [f]));
    } finally {
      setBusy(false);
    }
  }
  /** Buttons keep the keyboard focus when their page moves, and say where it went. */
  const [said, setSaid] = useState(''),
    grid = useRef<HTMLUListElement>(null),
    focus = useRef<{ id: number; act: string } | null>(null);
  useEffect(() => {
    const f = focus.current;
    focus.current = null;
    if (!f) return;
    const li = grid.current?.querySelector(`[data-id="${f.id}"]`),
      b = (act: string) => li?.querySelector<HTMLButtonElement>(`[data-act=${act}]:not(:disabled)`);
    (b(f.act) ?? b('earlier') ?? b('later'))?.focus();
  }, [pages]);
  const step = (i: number, act: 'earlier' | 'later') => {
    const to = i + (act === 'earlier' ? -1 : 1);
    focus.current = { id: pages[i].id, act };
    move(i, to);
    setSaid(`Page ${pages[i].at + 1} is now ${to + 1} of ${pages.length}.`);
  };
  const move = (from: number, to: number) =>
    setPages((l) => {
      if (to < 0 || to >= l.length) return l;
      const n = [...l];
      n.splice(to, 0, ...n.splice(from, 1));
      return n;
    });
  const turn = (i: number, by: number) =>
    setPages((l) => l.map((p, j) => (i < 0 || i === j ? { ...p, turn: p.turn + by } : p)));
  const typed = (s: string) => {
    setRange(s);
    setBad('');
    if (!s.trim()) return setPages((l) => l.map((p) => ({ ...p, on: false })));
    try {
      const on = new Set(parseRanges(s, pages.length).flat());
      setPages((l) => l.map((p) => ({ ...p, on: on.has(p.at) })));
    } catch (e) {
      if (!/-\s*$|,\s*$/.test(s)) setBad(errorText(e));
    }
  };
  const count = pages.filter((p) => p.on).length;
  async function go() {
    setBad('');
    setBusy(true);
    try {
      const keep =
        slug === 'remove-pages'
          ? pages.filter((p) => !p.on)
          : slug === 'extract-pages'
            ? pages.filter((p) => p.on)
            : pages;
      if (pick && !count) throw new UserError('Choose at least one page first.');
      if (!keep.length) throw new UserError('That would leave an empty PDF. Keep at least one page.');
      const src = await load(file!),
        { degrees } = await import('@cantoo/pdf-lib');
      // A plain rotation keeps the original file, so forms and bookmarks survive.
      const res = slug === 'rotate-pdf' ? src : await copyPages([{ doc: src, pages: keep.map((p) => p.at) }]);
      res.getPages().forEach((p, i) => {
        if (keep[i].turn)
          p.setRotation(degrees((((p.getRotation().angle + keep[i].turn) % 360) + 360) % 360));
      });
      setOut([{ name: `${baseName(file!.name)}-${t.suffix}.pdf`, blob: await save(res) }]);
    } catch (e) {
      setBad(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const reset = () => {
    setOut(null);
    setFile(null);
    setDoc(null);
    setPages([]);
    setRange('');
  };
  if (out) return <Results files={out} onReset={reset} onBack={() => setOut(null)} />;
  if (!doc)
    return (
      <div className="stack">
        {busy ? (
          <Progress value={-1} label="Opening your PDF" />
        ) : (
          <DropZone accept=".pdf,application/pdf" noun="PDF" onFiles={(f) => void open(f)} />
        )}
        <Problem>{bad}</Problem>
      </div>
    );
  return (
    <div className="stack">
      <div className="row">
        <p className="grow">{t.help}</p>
        {!pick && (
          <>
            <button className="btn mini" onClick={() => turn(-1, -90)}>
              <Icon name="rotate-ccw" />
              All left
            </button>
            <button className="btn mini" onClick={() => turn(-1, 90)}>
              <Icon name="rotate-cw" />
              All right
            </button>
          </>
        )}
        <button className="btn mini" onClick={reset}>
          Choose another PDF
        </button>
      </div>
      {pick && (
        <label className="field">
          <span className="lab">Or type the pages</span>
          <input className="in" value={range} placeholder="1-3, 5" onChange={(e) => typed(e.target.value)} />
        </label>
      )}
      <p className="sr" role="status">
        {said}
      </p>
      <ul className="pages" ref={grid}>
        {pages.map((p, i) => (
          <li
            key={p.id}
            data-id={p.id}
            className={`page${p.on ? (slug === 'remove-pages' ? ' off' : ' on') : ''}${drag === i ? ' drag' : ''}`}
            draggable={sort}
            onDragStart={() => setDrag(i)}
            onDragEnd={() => setDrag(-1)}
            onDragOver={(e) => {
              if (drag < 0) return;
              e.preventDefault();
              if (drag !== i) {
                move(drag, i);
                setDrag(i);
              }
            }}
          >
            {pick ? (
              <button
                className="paper"
                aria-pressed={p.on}
                aria-label={`Page ${p.at + 1}`}
                onClick={() => {
                  setRange('');
                  setPages((l) => l.map((x) => (x.id === p.id ? { ...x, on: !x.on } : x)));
                }}
              >
                <Thumb doc={doc} at={p.at} turn={p.turn} />
              </button>
            ) : (
              <div className="paper">
                <Thumb doc={doc} at={p.at} turn={p.turn} />
              </div>
            )}
            <span>Page {p.at + 1}</span>
            {!pick && (
              <div className="row">
                {sort && (
                  <button
                    className="btn mini sq"
                    aria-label={`Move page ${p.at + 1} earlier`}
                    data-act="earlier"
                    disabled={!i}
                    onClick={() => step(i, 'earlier')}
                  >
                    <Icon name="arrow-left" />
                  </button>
                )}
                <button
                  className="btn mini sq"
                  aria-label={`Turn page ${p.at + 1}`}
                  onClick={() => turn(i, 90)}
                >
                  <Icon name="rotate-cw" />
                </button>
                {sort && (
                  <>
                    <button
                      className="btn mini sq"
                      data-act="delete"
                      aria-label={`Delete page ${p.at + 1}`}
                      disabled={pages.length < 2}
                      onClick={() => {
                        focus.current = { id: (pages[i + 1] ?? pages[i - 1]).id, act: 'delete' };
                        setPages((l) => l.filter((_, j) => j !== i));
                        setSaid(`Page ${p.at + 1} was deleted.`);
                      }}
                    >
                      <Icon name="trash-2" />
                    </button>
                    <button
                      className="btn mini sq"
                      aria-label={`Move page ${p.at + 1} later`}
                      data-act="later"
                      disabled={i === pages.length - 1}
                      onClick={() => step(i, 'later')}
                    >
                      <Icon name="arrow-right" />
                    </button>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {busy ? (
        <Progress value={-1} label={doing(t.action)} />
      ) : (
        <div className="row">
          <button className="btn main" onClick={() => void go()}>
            {t.action}
          </button>
          {pick && (
            <span className="muted" role="status">
              {count} of {pages.length} chosen
            </span>
          )}
        </div>
      )}
      <Problem>{bad}</Problem>
    </div>
  );
}
