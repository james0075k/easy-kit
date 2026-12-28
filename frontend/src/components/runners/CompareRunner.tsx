'use client';
import { useState } from 'react';
import type { Change } from 'diff';
import { UserError } from '@/engines/options';
import { FileIcon, Icon } from '../Icon';
import { Answers, DropZone, errorText, Problem, Progress } from '../ui';

export default function CompareRunner() {
  const [f, setF] = useState<(File | null)[]>([null, null]),
    [busy, setBusy] = useState(false),
    [bad, setBad] = useState(''),
    [res, setRes] = useState<Change[] | null>(null);
  const put = (i: number, x: File | null) => {
    setRes(null);
    setF((l) => l.map((o, j) => (j === i ? x : o)));
  };
  async function go() {
    setBusy(true);
    setBad('');
    try {
      const [{ view }, { plainText }, { diffWordsWithSpace }] = await Promise.all([
        import('@/engines/files/pdf-core'),
        import('@/engines/files/pdf-text'),
        import('diff'),
      ]);
      const [a, b] = await Promise.all(
        f.map(async (x) => {
          const d = await view(x!);
          try {
            return await plainText(d);
          } finally {
            void d.loadingTask.destroy();
          }
        }),
      );
      if (!a || !b)
        throw new UserError(
          'One of these PDFs has no text. It is probably a scan, so run OCR PDF on it first.',
        );
      setRes(diffWordsWithSpace(a, b));
    } catch (e) {
      setBad(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const words = (k: 'added' | 'removed') =>
    res!.filter((c) => c[k]).reduce((n, c) => n + (c.value.match(/\S+/g)?.length ?? 0), 0);
  return (
    <div className="stack">
      <div className="two">
        {['Older version', 'Newer version'].map((l, i) => (
          <div key={l} className="stack" style={{ gap: '.5rem' }}>
            <span style={{ fontWeight: 560 }}>{l}</span>
            {f[i] ? (
              <ul className="files">
                <li>
                  <FileIcon name={f[i].name} />
                  <span className="name">{f[i].name}</span>
                  <button
                    className="btn mini sq"
                    aria-label={`Remove ${f[i].name}`}
                    onClick={() => put(i, null)}
                  >
                    <Icon name="x" />
                  </button>
                </li>
              </ul>
            ) : (
              <DropZone accept=".pdf,application/pdf" noun="PDF" onFiles={([x]) => put(i, x)} />
            )}
          </div>
        ))}
      </div>
      {busy ? (
        <Progress value={-1} label="Reading both files" />
      ) : (
        <div className="row">
          <button className="btn main" disabled={!f[0] || !f[1]} onClick={() => void go()}>
            Compare PDFs
          </button>
        </div>
      )}
      <Problem>{bad}</Problem>
      {res &&
        (res.length === 1 && !res[0].added && !res[0].removed ? (
          <p className="msg">
            <Icon name="check" />
            The text in both files is the same.
          </p>
        ) : (
          <>
            <Answers
              rows={[
                ['Words added', words('added')],
                ['Words removed', words('removed')],
              ]}
            />
            <div className="out" style={{ maxHeight: '60vh' }}>
              {res.map((c, i) =>
                c.added ? (
                  <ins key={i}>{c.value}</ins>
                ) : c.removed ? (
                  <del key={i}>{c.value}</del>
                ) : (
                  <span key={i}>{c.value}</span>
                ),
              )}
            </div>
          </>
        ))}
    </div>
  );
}
