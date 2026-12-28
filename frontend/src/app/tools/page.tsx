import { JsonLd } from '@/components/JsonLd';
import { ToolList } from '@/components/ToolCard';
import { listGraph, pageMeta } from '@/lib/seo';
import { categories, tools, toolsIn } from '@/tools/registry';
export const metadata = pageMeta(
  'All tools',
  `The full list of ${tools.length} free tools for PDFs, images, text, websites, data, units and calculations.`,
  '/tools',
);
export default function All() {
  return (
    <>
      <JsonLd data={listGraph('All tools', '/tools', tools)} />
      <div className="hero" style={{ paddingBottom: 0 }}>
        <h1 style={{ fontSize: 'clamp(2rem,1.3rem + 2.9vw,3.5rem)' }}>All {tools.length} tools</h1>
        <nav className="row jump" aria-label="Kinds of tools">
          {categories.map((c) => (
            <a key={c.id} className="btn" href={`#${c.id}`}>
              {c.name} <small>{toolsIn(c.id).length}</small>
            </a>
          ))}
        </nav>
      </div>
      {categories.map((c) => (
        <section key={c.id} id={c.id} className="group glass">
          <header>
            <h2>{c.name}</h2>
          </header>
          <ToolList tools={toolsIn(c.id)} plain />
        </section>
      ))}
    </>
  );
}
