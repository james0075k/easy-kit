'use client';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { find, readPages, type Found, type PageText, type Want } from '@/engines/files/pdf-find';
import { handOver } from '@/lib/files';
import { Icon } from '../Icon';
import { errorText, Problem, Progress } from '../ui';

export type Match = Found & { id: number; on: boolean };
const patterns: [Exclude<Want['kind'], 'text'>, string][] = [
  ['email', 'Emails'],
  ['phone', 'Phone numbers'],
  ['card', 'Card numbers'],
];
const names = { email: 'email addresses', phone: 'phone numbers', card: 'card numbers' };
const plural = (n: number, one: string, many = `${one}es`) =>
  `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
/** "2, 3 and 7". A long list is cut short. */
const listed = (l: number[]) =>
  (l.length > 8 ? [...l.slice(0, 8), `${l.length - 8} more`] : l).join(', ').replace(/, (?=[^,]*$)/, ' and ');
const step = 200;
let next = 1;

export default function FindPanel({
  doc,
  file,
  matches,
  onChange,
  onShow,
}: {
  doc: PDFDocumentProxy;
  file: File;
  matches: Match[];
  onChange: (m: Match[]) => void;
  onShow: (m: Match) => void;
}) {
  const [text, setText] = useState(''),
    [whole, setWhole] = useState(false),
    [pages, setPages] = useState<PageText[] | null>(null),
    [done, setDone] = useState(-1),
    [said, setSaid] = useState(''),
    [bad, setBad] = useState(''),
    [shown, setShown] = useState(step);
  const stop = useRef<AbortController>(null),
    box = useRef<HTMLInputElement>(null);
  useEffect(() => () => stop.current?.abort(), []);

  async function search(want: Want) {
    setBad('');
    setSaid('');
    if (want.kind === 'text' && !want.text.trim()) {
      setBad('Type a word or phrase to find.');
      box.current?.focus();
      return;
    }
    const c = new AbortController();
    stop.current = c;
    try {
      let read = pages;
      if (!read) {
        setDone(0);
        read = await readPages(doc, setDone, c.signal);
        setPages(read);
      }
      const what = want.kind === 'text' ? `“${want.text.trim()}”` : names[want.kind],
        fresh = find(read, want, matches),
        all = fresh.length || !matches.length ? fresh.length : find(read, want).length;
      onChange(
        [...matches, ...fresh.map((m) => ({ ...m, id: next++, on: true }))].sort(
          (a, b) => a.page - b.page || a.boxes[0][1] - b.boxes[0][1] || a.boxes[0][0] - b.boxes[0][0],
        ),
      );
      setSaid(
        fresh.length
          ? `Found ${plural(fresh.length, 'match')} for ${what}. Untick any you want to keep.`
          : all
            ? `Every match for ${what} is already in the list.`
            : `Nothing found for ${what}.`,
      );
      if (fresh.length) onShow({ ...fresh[0], id: 0, on: true });
    } catch (e) {
      if (!c.signal.aborted) setBad(errorText(e));
    } finally {
      if (!c.signal.aborted || stop.current === c) setDone(-1);
    }
  }
  const unread = pages?.filter((p) => p.unread).map((p) => p.page + 1) ?? [],
    gaps = pages?.filter((p) => p.gaps && !p.unread).map((p) => p.page + 1) ?? [],
    on = matches.filter((m) => m.on).length,
    busy = done >= 0;
  return (
    <section className="find stack" aria-label="Find and black out">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void search({ kind: 'text', text, whole });
        }}
      >
        <label className="field grow">
          <span className="lab">Find a word or phrase</span>
          <input
            ref={box}
            className="in"
            value={text}
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <button className="btn" disabled={busy}>
          <Icon name="search" />
          Find
        </button>
      </form>
      <div className="row">
        <span className="small muted">Or find all</span>
        {patterns.map(([kind, label]) => (
          <button key={kind} className="btn mini" disabled={busy} onClick={() => void search({ kind })}>
            {label}
          </button>
        ))}
        <label className="check small">
          <input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} />
          Whole words only
        </label>
      </div>
      {busy && <Progress value={done} label="Reading the pages" onStop={() => stop.current?.abort()} />}
      <Problem>{bad}</Problem>
      <p role="status" className={said ? 'small' : 'sr'}>
        {said}
      </p>
      {unread.length > 0 && (
        <p className="msg" role="note">
          <Icon name="info" />
          <span>
            {unread.length === doc.numPages
              ? doc.numPages === 1
                ? 'This page is'
                : 'All pages are'
              : `${unread.length === 1 ? 'Page' : 'Pages'} ${listed(unread)} ${unread.length === 1 ? 'is' : 'are'}`}{' '}
            probably scanned, so the words there cannot be searched. Draw boxes over them by hand, or make
            them searchable first with{' '}
            <Link href="/tools/ocr-pdf" onClick={() => handOver([file])}>
              OCR PDF
            </Link>
            , which sends the file to our server.
          </span>
        </p>
      )}
      {gaps.length > 0 && (
        <p className="msg" role="note">
          <Icon name="info" />
          <span>
            Some letters on {gaps.length === 1 ? 'page' : 'pages'} {listed(gaps)} are drawn without their
            text, so a search can miss words there. This is common in Nepali and Hindi files. Check{' '}
            {gaps.length === 1 ? 'that page' : 'those pages'} by eye.
          </span>
        </p>
      )}
      {matches.length > 0 && (
        <>
          <div className="row">
            <strong className="small grow">
              {on.toLocaleString('en')} of {plural(matches.length, 'match')} will be blacked out
            </strong>
            <button
              className="btn mini"
              onClick={() => onChange(matches.map((m) => ({ ...m, on: on < matches.length })))}
            >
              {on < matches.length ? 'Tick all' : 'Untick all'}
            </button>
            <button
              className="btn mini"
              onClick={() => {
                onChange([]);
                setSaid('The list is empty.');
                box.current?.focus();
              }}
            >
              Clear list
            </button>
          </div>
          <ul className="hits" tabIndex={0} aria-label="Matches">
            {matches.slice(0, shown).map((m) => (
              <li key={m.id}>
                <label className="check grow">
                  <input
                    type="checkbox"
                    checked={m.on}
                    onChange={(e) =>
                      onChange(matches.map((x) => (x.id === m.id ? { ...x, on: e.target.checked } : x)))
                    }
                  />
                  <span>
                    {m.before}
                    <mark>{m.text}</mark>
                    {m.after}
                    {m.hidden && <em className="muted"> (in a {m.hidden})</em>}
                  </span>
                </label>
                <button
                  className="btn mini"
                  aria-label={`Show “${m.text}” on page ${m.page + 1}`}
                  onClick={() => onShow(m)}
                >
                  Page {m.page + 1}
                </button>
              </li>
            ))}
          </ul>
          {matches.length > shown && (
            <button className="btn mini" onClick={() => setShown(shown + step)}>
              Show more ({(matches.length - shown).toLocaleString('en')} left)
            </button>
          )}
        </>
      )}
    </section>
  );
}
