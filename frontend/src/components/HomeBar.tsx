'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { handOver } from '@/lib/files';
import type { Tool } from '@/tools/types';
import { useSearch } from './HeaderActions';
import { Icon } from './Icon';
import { ToolCard } from './ToolCard';

const kind = (f: File): NonNullable<Tool['accepts']>[number] | null => {
  const e = f.name.split('.').pop()!.toLowerCase();
  return e === 'pdf'
    ? 'pdf'
    : e === 'ico'
      ? 'ico'
      : /^(docx?|odt|rtf)$/.test(e)
        ? 'word'
        : /^(xlsx?|ods)$/.test(e)
          ? 'excel'
          : /^(pptx?|odp)$/.test(e)
            ? 'powerpoint'
            : /^(srt|vtt)$/.test(e)
              ? 'subtitle'
              : f.type.startsWith('image/')
                ? 'image'
                : null;
};
/** Search by words, or drop a file and see only the tools that can open it. */
export function HomeBar() {
  const router = useRouter(),
    input = useRef<HTMLInputElement>(null);
  const { query, setQuery, found } = useSearch();
  const [over, setOver] = useState(false),
    [files, setFiles] = useState<File[]>([]),
    [fits, setFits] = useState<Tool[]>([]);
  async function take(list: FileList | null) {
    const f = [...(list ?? [])];
    if (!f.length) return;
    const k = kind(f[0]),
      { tools } = await import('@/tools/registry');
    setQuery('');
    setFiles(f);
    setFits(
      k
        ? tools.filter(
            (t) =>
              t.accepts?.includes(k) &&
              !(
                /^(jpg|png|webp)-to-/.test(t.slug) &&
                !f[0].type.includes(t.slug.split('-')[0].replace('jpg', 'jpeg'))
              ),
          )
        : [],
    );
  }
  const list = files.length ? fits : found,
    open = files.length > 0 || !!query.trim();
  return (
    <div
      className={`bar glass${over ? ' over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void take(e.dataTransfer.files);
      }}
    >
      <Icon name="search" />
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setFiles([]);
          setQuery(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && found[0]) router.push(`/tools/${found[0].slug}`);
          if (e.key === 'Escape') {
            setQuery('');
            setFiles([]);
          }
        }}
        placeholder="Try “merge pdf” or “kg to lb”"
        aria-label="Search all tools"
      />
      <button
        className="btn main"
        style={{ minHeight: 52 }}
        onClick={() => input.current?.click()}
        aria-label="Choose a file"
      >
        <Icon name="upload" />
        <span>Choose a file</span>
      </button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          void take(e.target.files);
          e.target.value = '';
        }}
      />
      {open && (
        <div className="drop-list glass">
          <p className="row small" role="status">
            <span className="grow">
              {files.length ? (
                fits.length ? (
                  <>
                    What do you want to do with{' '}
                    <b>{files.length > 1 ? `${files.length} files` : files[0].name}</b>?
                  </>
                ) : (
                  <>
                    No tool here opens <b>{files[0].name}</b> yet.
                  </>
                )
              ) : list.length ? (
                `${list.length} tool${list.length > 1 ? 's' : ''} found. Press Enter to open the first.`
              ) : (
                'No tool matches that. Try another word.'
              )}
            </span>
            <button
              className="btn mini sq"
              aria-label="Close"
              onClick={() => {
                setFiles([]);
                setQuery('');
              }}
            >
              <Icon name="x" />
            </button>
          </p>
          <div className="tools">
            {list.map((t) => (
              <ToolCard
                key={t.slug}
                tool={t}
                plain
                onClick={() => {
                  if (files.length) handOver(files);
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
