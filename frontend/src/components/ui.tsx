'use client';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Option, Values } from '@/engines/options';
import { UserError } from '@/engines/options';
import { download, formatBytes, takeOver, zip, type Output } from '@/lib/files';
import { FileIcon, Icon } from './Icon';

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
  const [over, setOver] = useState(false),
    first = useRef(true);
  useEffect(() => {
    if (first.current && !slim) {
      first.current = false;
      const f = takeOver();
      if (f.length) onFiles(multiple ? f : f.slice(0, 1));
    }
  });
  const take = (l: FileList | null) => {
    const f = [...(l ?? [])];
    if (f.length) onFiles(multiple ? f : f.slice(0, 1));
  };
  return (
    <label
      className={`drop${slim ? ' slim' : ''}${over ? ' over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
    >
      <input
        className="sr"
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          take(e.target.files);
          e.target.value = '';
        }}
      />
      {slim ? (
        <>
          <Icon name="plus" /> Add more
        </>
      ) : (
        <>
          <span style={{ fontSize: '1.9rem' }}>
            <Icon name="upload" />
          </span>
          <strong>Choose {multiple ? `${noun}s` : `a ${noun}`.replace(/^a (?=[AEIOU](?!S))/, 'an ')}</strong>
          <span className="muted">or drop {multiple ? 'them' : 'it'} here</span>
        </>
      )}
    </label>
  );
}
export function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <div className="stack" style={{ gap: '.4rem' }} role="status">
      <span className="small">
        {label ?? 'Working'}
        {value >= 0 ? `, ${Math.round(value * 100)}%` : ''}
      </span>
      <div className="meter">
        <i
          className={value < 0 ? 'wait' : ''}
          style={value >= 0 ? { transform: `scaleX(${value})` } : undefined}
        />
      </div>
    </div>
  );
}
export function Results({
  files,
  notes = [],
  onReset,
}: {
  files: Output[];
  notes?: string[];
  onReset: () => void;
}) {
  const head = useRef<HTMLHeadingElement>(null),
    [busy, setBusy] = useState(false);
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
  return (
    <div className="stack">
      <h2 ref={head} tabIndex={-1} style={{ outline: 'none' }}>
        {files.length > 1 ? `Your ${files.length} files are ready` : 'Your file is ready'}
      </h2>
      {notes.map((n) => (
        <p key={n} className="muted">
          {n}
        </p>
      ))}
      <div className="row">
        {files.length === 1 ? (
          <button className="btn main" onClick={() => download(files[0])}>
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
                download(await zip(files, 'files.zip'));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Icon name="download" />
            Download all as ZIP
          </button>
        )}
        <button className="btn" onClick={onReset}>
          <Icon name="refresh-cw" />
          Start again
        </button>
      </div>
      <ul className="files">
        {files.map((f, i) => (
          <li key={f.name + i}>
            {urls[i] ? <img src={urls[i]} alt="" /> : <FileIcon name={f.name} />}
            <span className="name">{f.name}</span>
            <span className="small muted">{formatBytes(f.blob.size)}</span>
            <button className="btn mini sq" aria-label={`Download ${f.name}`} onClick={() => download(f)}>
              <Icon name="download" />
            </button>
          </li>
        ))}
      </ul>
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
