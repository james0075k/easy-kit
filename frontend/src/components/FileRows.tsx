'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react';
import { formatBytes } from '@/lib/files';
import { FileIcon, Icon } from './Icon';

const ids = new WeakMap<File, number>();
let next = 0;
/** Two files can share a name, so each gets a number of its own. */
const idOf = (f: File) => {
  if (!ids.has(f)) ids.set(f, ++next);
  return ids.get(f)!;
};
/** The chosen files. Rows move with the arrow buttons, or by dragging the handle with a mouse or a finger. */
export function FileRows({
  files,
  onChange,
  say,
}: {
  files: File[];
  onChange: (f: File[]) => void;
  /** Tells screen readers what changed. */
  say: (t: string) => void;
}) {
  const list = useRef<HTMLUListElement>(null),
    /** Where the keyboard focus goes once the rows have changed. */
    focus = useRef<{ at: number; act: 'up' | 'down' | 'remove' } | null>(null),
    tops = useRef(new Map<string, number>()),
    cancel = useRef<() => void>(undefined);
  const thumbs = useMemo(
    () => files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : '')),
    [files],
  );
  useEffect(() => () => thumbs.forEach((u) => u && URL.revokeObjectURL(u)), [thumbs]);
  useEffect(() => () => cancel.current?.(), []);
  useLayoutEffect(() => {
    const rows = [...list.current!.children] as HTMLElement[],
      was = tops.current,
      calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    tops.current = new Map(rows.map((r) => [r.dataset.id!, r.offsetTop]));
    const f = focus.current;
    focus.current = null;
    if (!f) return;
    // Rows glide to their new places, so the eye can follow the swap.
    if (!calm)
      for (const r of rows) {
        const by = (was.get(r.dataset.id!) ?? r.offsetTop) - r.offsetTop;
        if (by)
          r.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], {
            duration: 200,
            easing: 'ease-out',
          });
      }
    const row = rows[Math.min(f.at, rows.length - 1)],
      button = (act: string) => row.querySelector<HTMLButtonElement>(`[data-act=${act}]:not(:disabled)`);
    (button(f.act) ?? button('up') ?? button('down') ?? button('remove'))?.focus();
  }, [files]);

  const place = (from: number, to: number) => {
    const n = [...files];
    n.splice(to, 0, ...n.splice(from, 1));
    onChange(n);
    say(`${files[from].name} is now ${to + 1} of ${files.length}.`);
  };
  const step = (i: number, act: 'up' | 'down') => {
    const to = i + (act === 'up' ? -1 : 1);
    focus.current = { at: to, act };
    place(i, to);
  };
  /** The rows only slide while they are dragged. The order changes once, when the row is let go. */
  function grab(e: PointerEvent, i: number) {
    if (e.button || cancel.current) return;
    e.preventDefault();
    const ul = list.current!,
      rows = [...ul.children] as HTMLElement[],
      box = rows.map((r) => ({ top: r.offsetTop, h: r.offsetHeight })),
      last = box[box.length - 1],
      gap = box[1].top - box[0].top - box[0].h,
      from = e.clientY + scrollY;
    let to = i,
      y = e.clientY,
      frame = 0;
    const draw = () => {
      const by = Math.min(
        last.top + last.h - box[i].top - box[i].h,
        Math.max(box[0].top - box[i].top, y + scrollY - from),
      );
      const top = box[i].top + by,
        end = top + box[i].h;
      to = box.filter((b, j) => j !== i && b.top + b.h / 2 < (j > i ? end : top)).length;
      rows.forEach((r, j) => {
        const shift = j > i && j <= to ? -1 : j < i && j >= to ? 1 : 0;
        r.style.transform = `translateY(${j === i ? by : shift * (box[i].h + gap)}px)`;
      });
    };
    const scroll = () => {
      const by = y < 110 ? -9 : y > innerHeight - 70 ? 9 : 0;
      if (by) {
        scrollBy({ top: by, behavior: 'instant' });
        draw();
      }
      frame = requestAnimationFrame(scroll);
    };
    const move = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      y = m.clientY;
      draw();
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', drop);
      removeEventListener('pointercancel', stop);
      removeEventListener('keydown', key);
      ul.classList.remove('sorting');
      rows[i].classList.remove('held');
      rows.forEach((r) => (r.style.transform = ''));
      cancel.current = undefined;
    };
    const drop = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      stop();
      if (to !== i) place(i, to);
    };
    const key = (k: KeyboardEvent) => {
      if (k.key === 'Escape') stop();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', stop);
    addEventListener('keydown', key);
    cancel.current = stop;
    ul.classList.add('sorting');
    rows[i].classList.add('held');
    frame = requestAnimationFrame(scroll);
  }
  const many = files.length > 1;
  return (
    <ul className="files" ref={list}>
      {files.map((f, i) => (
        <li key={idOf(f)} data-id={idOf(f)}>
          {many && (
            <span className="handle" aria-hidden="true" onPointerDown={(e) => grab(e, i)}>
              <Icon name="grip-vertical" />
            </span>
          )}
          {thumbs[i] ? <img src={thumbs[i]} alt="" draggable={false} /> : <FileIcon name={f.name} />}
          <span className="name">{f.name}</span>
          <span className="small muted">{formatBytes(f.size)}</span>
          {many && (
            <>
              <button
                className="btn mini sq"
                data-act="up"
                disabled={!i}
                aria-label={`Move ${f.name} up`}
                onClick={() => step(i, 'up')}
              >
                <Icon name="arrow-up" />
              </button>
              <button
                className="btn mini sq"
                data-act="down"
                disabled={i === files.length - 1}
                aria-label={`Move ${f.name} down`}
                onClick={() => step(i, 'down')}
              >
                <Icon name="arrow-down" />
              </button>
            </>
          )}
          <button
            className="btn mini sq"
            data-act="remove"
            aria-label={`Remove ${f.name}`}
            onClick={() => {
              if (many) focus.current = { at: i, act: 'remove' };
              onChange(files.filter((x) => x !== f));
              say(`${f.name} was removed.`);
            }}
          >
            <Icon name="x" />
          </button>
        </li>
      ))}
    </ul>
  );
}
