import type { Metadata } from 'next';
import Link from 'next/link';
import { HomeBar } from '@/components/HomeBar';
import { JsonLd } from '@/components/JsonLd';
import { ToolList } from '@/components/ToolCard';
import { siteGraph } from '@/lib/seo';
import { categories, getTool, popular, tools, toolsIn } from '@/tools/registry';

export const metadata: Metadata = { alternates: { canonical: '/' } };
export default function Home() {
  return (
    <>
      <JsonLd data={siteGraph()} />
      <section className="hero">
        <h1>Drop a file, or say what you need done.</h1>
        <p>
          {tools.length} free tools for PDFs, pictures, text, code and everyday sums. Most of them work inside
          your browser, so your files never leave your device.
        </p>
        <HomeBar />
        <nav className="panes" aria-label="Kinds of tools">
          {categories.map((c) => (
            <Link key={c.id} href={`/category/${c.id}`} className={`c-${c.id}`}>
              <i />
              <b>{c.short}</b>
              <small>{toolsIn(c.id).length} tools</small>
            </Link>
          ))}
        </nav>
      </section>
      <section className="group glass">
        <header>
          <h2>Used most often</h2>
        </header>
        <ToolList tools={popular.map((s) => getTool(s)!)} />
      </section>
      {categories.map((c) => {
        const all = toolsIn(c.id);
        return (
          <section key={c.id} className="group glass" aria-labelledby={`g-${c.id}`}>
            <header>
              <div>
                <h2 id={`g-${c.id}`}>{c.name}</h2>
                <p>{c.description}</p>
              </div>
              {all.length > 12 && <Link href={`/category/${c.id}`}>See all {all.length}</Link>}
            </header>
            <ToolList tools={all.slice(0, 12)} plain />
          </section>
        );
      })}
    </>
  );
}
