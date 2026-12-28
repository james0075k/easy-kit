'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { handOver, kind, type Output } from '@/lib/files';
import type { Tool } from '@/tools/types';
import { ToolCard } from './ToolCard';

/** Offers the tools people often need next. The finished files go along, inside the browser. */
export function NextTools({ files }: { files: Output[] }) {
  const slug = usePathname().split('/').pop()!,
    [tools, setTools] = useState<Tool[]>([]);
  useEffect(() => {
    let on = true;
    const kinds = new Set(files.map((f) => kind(f.name, f.blob.type)));
    void import('@/tools/registry').then((r) => {
      if (on) setTools(kinds.size === 1 ? r.nextTools([...kinds][0], files.length, slug) : []);
    });
    return () => {
      on = false;
    };
  }, [files, slug]);
  if (!tools.length) return null;
  return (
    <section className="stack next">
      <h3>{files.length > 1 ? 'Do more with these files' : 'Do more with this file'}</h3>
      <div className="tools">
        {tools.map((t) => (
          <ToolCard
            key={t.slug}
            tool={t}
            plain
            onClick={() => handOver(files.map((f) => new File([f.blob], f.name, { type: f.blob.type })))}
          />
        ))}
      </div>
    </section>
  );
}
