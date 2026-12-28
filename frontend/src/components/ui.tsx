'use client';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Option, Values } from '@/engines/options';
import { UserError } from '@/engines/options';
import { download, fits, formatBytes, formats, handOver, takeOver, zip, type Output } from '@/lib/files';
import Link from 'next/link';
import { usePageDrop } from './drop';
import { FileIcon, Icon } from './Icon';
import { NextTools } from './NextTools';

export const errorText = (e: unknown) => {
  if (e instanceof UserError) return e.message;
  console.error(e);
  return 'Something went wrong with this file. Try again, or try a different file.';
};
export const Problem = ({ children }: { children: ReactNode }) =>
  children ? (
    <p className="msg bad" role="alert">
      <Icon name="info" />
      <span>{children}</span>
    </p>
  ) : null;

export function OptionFields({
  options,
  values,
  onChange,
}: {
  options: Option[];
  values: Values;
  onChange: (v: Values) => void;
}) {
  const base = useId(),
    set = (id: string, v: string | number | boolean) => onChange({ ...values, [id]: v });
  return (
    <div className="opts">
      {options
        .filter((o) => o.showIf?.(values) ?? true)
        .map((o) => {
          const id = `${base}-${o.id}`,
            v = values[o.id],
            hint = o.hint && (
              <span className="hint" id={`${id}-h`}>
                {o.hint}
              </span>
            ),
            d = o.hint ? `${id}-h` : undefined;
          if (o.type === 'checkbox')
            return (
              <label key={o.id} className="check">
                <input type="checkbox" checked={!!v} onChange={(e) => set(o.id, e.target.checked)} />
                {o.label}
              </label>
            );
          return (
            <div key={o.id} className={`field${o.type === 'textarea' ? ' wide' : ''}`}>
              <label className="lab" htmlFor={id}>
                {o.label}
              </label>
              {o.type === 'select' ? (
                <select
                  className="in"
                  id={id}
                  value={String(v)}
                  aria-describedby={d}
                  onChange={(e) => set(o.id, e.target.value)}
                >
                  {o.choices.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : o.type === 'textarea' ? (
                <textarea
                  className="in"
                  id={id}
                  value={String(v)}
                  aria-describedby={d}
                  onChange={(e) => set(o.id, e.target.value)}
                />
              ) : o.type === 'range' ? (
                <div className="unit">
                  <input
                    type="range"
                    id={id}
                    min={o.min}
                    max={o.max}
                    step={o.step ?? 1}
                    value={Number(v)}
                    onChange={(e) => set(o.id, Number(e.target.value))}
                  />
                  <span>
                    {String(v)}
                    {o.unit}
                  </span>
                </div>
              ) : o.type === 'number' ? (
                <div className="unit">
                  <input
                    className="in"
                    type="number"
                    inputMode="decimal"
                    id={id}
                    min={o.min}
                    max={o.max}
                    step="any"
                    value={String(v)}
                    aria-describedby={d}
                    onChange={(e) => set(o.id, e.target.value)}
                  />
                  {o.unit && <span>{o.unit}</span>}
                </div>
              ) : o.type === 'image' ? (
                <input
                  className="in"
                  type="file"
                  accept="image/*"
                  id={id}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) set(o.id, URL.createObjectURL(f));
                  }}
                />
              ) : (
                <input
                  className="in"
                  type={o.type}
                  id={id}
                  value={String(v)}
                  placeholder={o.placeholder}
                  aria-describedby={d}
                  autoComplete={o.type === 'password' ? 'new-password' : 'off'}
                  onChange={(e) => set(o.id, e.target.value)}
                />
              )}
              {hint}
            </div>
          );
        })}
    </div>
  );
}

const fixes: Record<string, string> = {
  'unlock-pdf': 'Open Unlock PDF',
  'repair-pdf': 'Open Repair PDF',
  'ocr-pdf': 'Open OCR PDF',
};
/** The error in words, with a link to the tool that can fix it. The file goes along. */
export function explain(e: unknown, files: File[]): ReactNode {
  const text = errorText(e);
  if (!(e instanceof UserError) || !e.tool) return text;
  const slug = e.tool;
  return (
    <>
      {text}{' '}
      {files.length === 1 && (
        <Link href={`/tools/${slug}`} onClick={() => handOver(files)}>
          {fixes[slug]}
        </Link>
      )}
      {files.length > 1 && <Link href={`/tools/${slug}`}>{fixes[slug]}</Link>}
    </>
  );
}
export function DropZone({
  accept,
  noun,
  multiple,
  slim,
  onFiles,
}: {
  accept: string;
  noun: string;
  multiple?: boolean;
  slim?: boolean;
  onFiles: (f: File[]) => void;
}) {
  const box = useRef<HTMLLabelElement>(null),
    [bad, setBad] = useState(''),
    first = useRef(true);
  useEffect(() => {
    if (first.current && !slim) {
      first.current = false;
      const f = takeOver();
      if (f.length) take(multiple ? f : f.slice(0, 1));
    }
  });
  function take(all: File[]) {
    const good = all.filter((f) => fits(f, accept)),
      wrong = all.length - good.length;
    if (!all.length) return;
    if (wrong)
      setBad(
        `${wrong === 1 ? `“${all.find((f) => !good.includes(f))!.name}” can’t` : `${wrong} of these files can’t`} be used here. This tool takes ${formats(accept)}.${good.length && multiple ? ' The rest were added.' : ''}`,
      );
    else if (!multiple && good.length > 1) setBad(`This tool works on one ${noun} at a time.`);
    else setBad('');
    if (good.length && (multiple || all.length === 1)) onFiles(good);
  }
  const over = usePageDrop(box, take);
  const one = `a ${noun}`.replace(/^a (?=[AEIOU](?!S))/, 'an ');
  return (
    <>
      <label ref={box} data-drop className={`drop${slim ? ' slim' : ''}${over ? ' over' : ''}`}>
        <input
          className="sr"
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={(e) => {
            take([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
        {slim ? (
          <>
            <Icon name={multiple ? 'plus' : 'refresh-cw'} />
            {over ? 'Drop anywhere on the page' : multiple ? 'Add more' : `Use another ${noun}`}
          </>
        ) : (
          <>
            <span style={{ fontSize: '1.9rem' }}>
              <Icon name="upload" />
            </span>
            <strong>{over ? 'Drop anywhere on the page' : `Choose ${multiple ? `${noun}s` : one}`}</strong>
            <span className="muted if-mouse">
              {over ? '\u00a0' : `or drop ${multiple ? 'them' : 'it'} here`}
            </span>
          </>
        )}
      </label>
      <Problem>{bad}</Problem>
    </>
  );
}
/** "Merge PDFs" becomes "Merging PDFs", so the button and the progress use the same words. */
export const doing = (action: string) =>
  action.replace(/^\S+/, (w) => w.replace(/(?<=^(Spli|Fli|Cro))([tp])$/, '$2$2').replace(/e$/, '') + 'ing');

export function Progress({ value, label, onStop }: { value: number; label?: string; onStop?: () => void }) {
  const box = useRef<HTMLDivElement>(null),
    [slow, setSlow] = useState(false),
    stoppable = !!onStop;
  useEffect(() => {
    // The button that started this has gone, so the keyboard carries on from here.
    if (stoppable) box.current?.focus({ preventScroll: true });
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, [stoppable]);
  const percent = value >= 0 ? Math.round(value * 100) : undefined;
  return (
    <div className="stack progress" ref={box} tabIndex={-1}>
      <div className="row">
        <span className="small grow">
          <span role="status">{label ?? 'Working'}</span>
          {percent === undefined ? '' : `, ${percent}%`}
        </span>
        {onStop && (
          <button className="btn mini" onClick={onStop}>
            Stop
          </button>
        )}
      </div>
      <div
        className="meter"
        role="progressbar"
        aria-label={label ?? 'Working'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <i
          className={value < 0 ? 'wait' : ''}
          style={value >= 0 ? { transform: `scaleX(${value})` } : undefined}
        />
      </div>
      <span className="small muted" role="status">
        {slow ? 'Still working. Big files take longer, so keep this tab open.' : ''}
      </span>
    </div>
  );
}
export function Results({
  files,
  notes = [],
  onReset,
  onBack,
}: {
  files: Output[];
  notes?: string[];
  onReset: () => void;
  /** Goes back with the files and settings still in place. */
  onBack?: () => void;
}) {
  const head = useRef<HTMLHeadingElement>(null),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  const urls = useMemo(
    () =>
      files.map((f) =>
        f.blob.type.startsWith('image/') && files.length <= 60 ? URL.createObjectURL(f.blob) : '',
      ),
    [files],
  );
  useEffect(() => {
    head.current?.focus();
    return () => urls.forEach((u) => u && URL.revokeObjectURL(u));
  }, [urls]);
  const give = (f: Output) => {
    download(f);
    setSaved(true);
  };
  return (
    <div className="stack">
      <h2 ref={head} tabIndex={-1} className="done">
        <Icon name="check" />
        {files.length > 1 ? `Your ${files.length} files are ready` : 'Your file is ready'}
      </h2>
      {notes.map((n) => (
        <p key={n} className="muted">
          {n}
        </p>
      ))}
      <ul className="files">
        {files.map((f, i) => (
          <li key={f.name + i}>
            {urls[i] ? <img src={urls[i]} alt="" draggable={false} /> : <FileIcon name={f.name} />}
            <span className="name">{f.name}</span>
            <span className="small muted">{formatBytes(f.blob.size)}</span>
            {files.length > 1 && (
              <button className="btn mini sq" aria-label={`Download ${f.name}`} onClick={() => give(f)}>
                <Icon name="download" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="row">
        {files.length === 1 ? (
          <button className="btn main" onClick={() => give(files[0])}>
            <Icon name="download" />
            Download
          </button>
        ) : (
          <button
            className="btn main"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                give(await zip(files, 'files.zip'));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Icon name="download" />
            Download all as ZIP
          </button>
        )}
        {onBack && (
          <button className="btn" onClick={onBack}>
            <Icon name="arrow-left" />
            Change something
          </button>
        )}
        <button className="btn" onClick={onReset}>
          <Icon name="refresh-cw" />
          Start again
        </button>
      </div>
      <p className="small muted" role="status">
        {saved ? 'The download has started. Look in your downloads folder.' : ''}
      </p>
      <NextTools files={files} />
    </div>
  );
}
export function Copy({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="btn mini"
      disabled={!text}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch {
          /* the browser refused */
        }
      }}
    >
      <Icon name={done ? 'check' : 'copy'} />
      <span aria-live="polite">{done ? 'Copied' : label}</span>
    </button>
  );
}
export const Answers = ({ rows, long }: { rows: [string, ReactNode][]; long?: boolean }) => (
  <dl className={`answers${long ? ' long' : ''}`} aria-live="polite">
    {rows.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);
