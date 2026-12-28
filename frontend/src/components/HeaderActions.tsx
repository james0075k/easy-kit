'use client';
import { useEffect, useRef, useState } from 'react';
import type { Tool } from '@/tools/types';
import { Art } from './Art';
import { useDropGuard } from './drop';
import { Icon } from './Icon';
import { ToolCard } from './ToolCard';

/** The tool list is only downloaded when somebody starts to search. */
export function useSearch() {
  const [query, setQuery] = useState(''),
    [found, setFound] = useState<Tool[]>([]);
  useEffect(() => {
    let on = true;
    if (!query.trim()) setFound([]);
    else
      void import('@/tools/registry').then((r) => {
        if (on) setFound(r.search(query));
      });
    return () => {
      on = false;
    };
  }, [query]);
  return { query, setQuery, found };
}
export function HeaderActions() {
  const box = useRef<HTMLDialogElement>(null),
    { query, setQuery, found } = useSearch();
  useDropGuard();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!box.current?.open) box.current?.showModal();
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  const close = () => {
    box.current?.close();
    setQuery('');
  };
  const theme = () => {
    const d = document.documentElement,
      t = d.dataset.theme === 'dark' ? 'light' : 'dark';
    d.dataset.theme = t;
    try {
      localStorage.setItem('theme', t);
    } catch {
      /* storage is off */
    }
  };
  return (
    <>
      <button
        className="btn"
        onClick={() => box.current?.showModal()}
        aria-label="Search tools"
        title="Search tools (Ctrl K)"
      >
        <Icon name="search" />
        <span className="small">Search</span>
      </button>
      <button className="btn sq" onClick={theme} aria-label="Switch between light and dark">
        <Icon name="sun" className="sun" />
      </button>
      <dialog
        ref={box}
        aria-label="Search tools"
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        onClose={() => setQuery('')}
      >
        <div className="stack">
          <div className="row">
            <input
              className="in grow"
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="What do you need to do?"
              aria-label="Search tools"
            />
            <button className="btn sq" onClick={close} aria-label="Close">
              <Icon name="x" />
            </button>
          </div>
          <div className="tools" style={{ gridTemplateColumns: '1fr' }}>
            {found.map((t) => (
              <ToolCard key={t.slug} tool={t} onClick={close} />
            ))}
          </div>
          {!!query.trim() && !found.length && <Art name="none" small />}
          <p className="muted small" role="status">
            {query.trim() && !found.length
              ? 'No tool matches that. Try another word, such as “resize” or “json”.'
              : ''}
          </p>
        </div>
      </dialog>
    </>
  );
}
