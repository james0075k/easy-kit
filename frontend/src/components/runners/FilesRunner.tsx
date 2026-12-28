'use client';
import { useEffect, useMemo, useState } from 'react';
import { defaults, type Values } from '@/engines/options';
import { imageEngines } from '@/engines/files/image';
import { pdfEngines } from '@/engines/files/pdf';
import { formatBytes, type Output } from '@/lib/files';
import { FileIcon, Icon } from '../Icon';
import { DropZone, errorText, OptionFields, Problem, Progress, Results } from '../ui';

export default function FilesRunner({ slug }: { slug: string }) {
  const e = pdfEngines[slug] ?? imageEngines[slug];
  const [files, setFiles] = useState<File[]>([]),
    [v, setV] = useState<Values>(() => defaults(e.options));
  const [busy, setBusy] = useState<{ n: number; label?: string } | null>(null),
    [out, setOut] = useState<{ files: Output[]; notes: string[] } | null>(null),
    [bad, setBad] = useState('');
  const thumbs = useMemo(
    () => files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : '')),
    [files],
  );
  useEffect(() => () => thumbs.forEach((u) => u && URL.revokeObjectURL(u)), [thumbs]);
  const move = (i: number, by: number) =>
    setFiles((l) => {
      const n = [...l];
      [n[i], n[i + by]] = [n[i + by], n[i]];
      return n;
    });
  async function go() {
    setBad('');
    setBusy({ n: 0 });
    const notes: string[] = [];
    try {
      const r = await e.run(files, v, {
        progress: (n, label) => setBusy({ n, label }),
        note: (t) => notes.push(t),
      });
      setOut({ files: r, notes });
    } catch (x) {
      setBad(errorText(x));
    } finally {
      setBusy(null);
    }
  }
  if (out)
    return (
      <Results
        {...out}
        onReset={() => {
          setOut(null);
          setFiles([]);
        }}
      />
    );
  const short = (e.min ?? 1) > files.length;
  return (
    <div className="stack">
      {files.length > 0 && (
        <ul className="files">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              {thumbs[i] ? <img src={thumbs[i]} alt="" /> : <FileIcon name={f.name} />}
              <span className="name">{f.name}</span>
              <span className="small muted">{formatBytes(f.size)}</span>
              {files.length > 1 && (
                <>
                  <button
                    className="btn mini sq"
                    disabled={!i}
                    aria-label={`Move ${f.name} up`}
                    onClick={() => move(i, -1)}
                  >
                    <Icon name="arrow-up" />
                  </button>
                  <button
                    className="btn mini sq"
                    disabled={i === files.length - 1}
                    aria-label={`Move ${f.name} down`}
                    onClick={() => move(i, 1)}
                  >
                    <Icon name="arrow-down" />
                  </button>
                </>
              )}
              <button
                className="btn mini sq"
                aria-label={`Remove ${f.name}`}
                onClick={() => setFiles((l) => l.filter((_, j) => j !== i))}
              >
                <Icon name="x" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {(!files.length || e.multiple) && (
        <DropZone
          accept={e.accept}
          noun={e.noun}
          multiple={e.multiple}
          slim={files.length > 0}
          onFiles={(f) => {
            setBad('');
            setFiles((l) => (e.multiple ? [...l, ...f] : f));
          }}
        />
      )}
      {files.length > 0 && (
        <>
          {e.options && <OptionFields options={e.options} values={v} onChange={setV} />}
          {busy ? (
            <Progress value={busy.n} label={busy.label} />
          ) : (
            <div className="row">
              <button className="btn main" disabled={short} onClick={() => void go()}>
                {e.action}
              </button>
              {short && <span className="muted">Add at least {e.min} files.</span>}
            </div>
          )}
        </>
      )}
      <Problem>{bad}</Problem>
    </div>
  );
}
