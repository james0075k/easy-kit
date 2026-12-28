'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { defaults, type Values } from '@/engines/options';
import { imageEngines } from '@/engines/files/image';
import { pdfEngines } from '@/engines/files/pdf';
import type { Output } from '@/lib/files';
import { FileRows } from '../FileRows';
import { doing, DropZone, explain, OptionFields, Problem, Progress, Results } from '../ui';

export default function FilesRunner({ slug }: { slug: string }) {
  const e = pdfEngines[slug] ?? imageEngines[slug];
  const [files, setFiles] = useState<File[]>([]),
    [v, setV] = useState<Values>(() => defaults(e.options));
  const [busy, setBusy] = useState<{ n: number; label?: string } | null>(null),
    [out, setOut] = useState<{ files: Output[]; notes: string[] } | null>(null),
    [bad, setBad] = useState<ReactNode>(''),
    [said, setSaid] = useState('');
  const job = useRef<AbortController>(undefined),
    action = useRef<HTMLButtonElement>(null),
    box = useRef<HTMLDivElement>(null),
    /** True when the work ended without a result, so the focus goes back to the button. */
    again = useRef(false);
  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => {
    if (busy || !again.current) return;
    again.current = false;
    action.current?.focus();
  }, [busy]);
  async function go() {
    const mine = new AbortController();
    job.current = mine;
    setBad('');
    setSaid('');
    setBusy({ n: 0 });
    const notes: string[] = [];
    try {
      const r = await e.run(files, v, {
        progress: (n, label) => {
          mine.signal.throwIfAborted();
          setBusy({ n, label });
        },
        note: (t) => notes.push(t),
        signal: mine.signal,
      });
      if (mine.signal.aborted) return;
      setOut({ files: r, notes });
    } catch (x) {
      if (mine.signal.aborted) return;
      again.current = true;
      setBad(explain(x, files));
    }
    setBusy(null);
  }
  function stop() {
    job.current?.abort();
    again.current = true;
    setBusy(null);
    setSaid('Stopped. Your files are still here.');
  }
  if (out)
    return (
      <Results
        {...out}
        onBack={() => setOut(null)}
        onReset={() => {
          setOut(null);
          setFiles([]);
          setSaid('');
        }}
      />
    );
  const short = (e.min ?? 1) > files.length;
  return (
    <div className="stack" ref={box}>
      <fieldset className="stack" disabled={!!busy}>
        {files.length > 0 && (
          <FileRows
            files={files}
            say={setSaid}
            onChange={(f) => {
              setBad('');
              setFiles(f);
              if (!f.length)
                requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('.drop input')?.focus());
            }}
          />
        )}
        {!busy && (
          <DropZone
            accept={e.accept}
            noun={e.noun}
            multiple={e.multiple}
            slim={files.length > 0}
            onFiles={(f) => {
              setBad('');
              setFiles((l) => (e.multiple ? [...l, ...f] : f));
              setSaid(f.length > 1 ? `${f.length} files were added.` : `${f[0].name} was added.`);
            }}
          />
        )}
        {files.length > 0 && e.options && (
          <OptionFields
            options={e.options}
            values={v}
            onChange={(x) => {
              setBad('');
              setV(x);
            }}
          />
        )}
      </fieldset>
      {busy ? (
        <Progress value={busy.n} label={busy.label ?? doing(e.action)} onStop={stop} />
      ) : (
        files.length > 0 && (
          <div className="row">
            <button ref={action} className="btn main" disabled={short} onClick={() => void go()}>
              {e.action}
            </button>
            {short && <span className="muted">Add at least {e.min} files.</span>}
          </div>
        )
      )}
      <Problem>{bad}</Problem>
      <p className={said.startsWith('Stopped') ? 'small muted' : 'sr'} role="status">
        {said}
      </p>
    </div>
  );
}
