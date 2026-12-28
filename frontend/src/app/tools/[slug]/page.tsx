import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon, ToolIcon } from '@/components/Icon';
import { JsonLd } from '@/components/JsonLd';
import { ToolList } from '@/components/ToolCard';
import { ToolRunner } from '@/components/ToolRunner';
import { pageMeta, toolGraph, toolTitle } from '@/lib/seo';
import { example, faqs, privacy, steps } from '@/tools/content';
import { getCategory, getTool, related, tools } from '@/tools/registry';
type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => tools.map((t) => ({ slug: t.slug }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = getTool((await params).slug)!;
  return pageMeta(toolTitle(t), `${t.description} Free, with no account needed.`, `/tools/${t.slug}`, true);
}
export default async function ToolPage({ params }: Props) {
  const t = getTool((await params).slug);
  if (!t) notFound();
  const c = getCategory(t.category)!,
    ex = example(t);
  return (
    <article className={`c-${t.category}`}>
      <JsonLd data={toolGraph(t)} />
      <nav aria-label="Breadcrumb">
        <ol className="crumbs">
          <li>
            <Link href="/">Home</Link>
          </li>
          <li>
            <Link href={`/category/${c.id}`}>{c.name}</Link>
          </li>
          <li aria-current="page">{t.name}</li>
        </ol>
      </nav>
      <header className="title">
        <ToolIcon {...t} big />
        <div>
          <h1>{t.name}</h1>
          <p>{t.description}</p>
        </div>
      </header>
      <section className="work glass" aria-label={t.name}>
        <ToolRunner slug={t.slug} runner={t.runner} />
      </section>
      <p className="where">
        <Icon name={t.runsOn === 'browser' ? 'laptop' : 'cloud'} />
        {privacy(t)}
      </p>
      <div className="info">
        <div>
          <section>
            <h2>How to use it</h2>
            <ol className="steps">
              {steps(t).map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </section>
          {ex && (
            <section>
              <h2>{ex.title}</h2>
              <div className="scroll">
                <table className="table">
                  <thead>
                    <tr>
                      {ex.head.map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ex.rows.map((r) => (
                      <tr key={r[0]}>
                        {r.map((x, i) => (
                          <td key={i}>{x}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          <section className="faq">
            <h2>Questions</h2>
            {faqs(t).map((f) => (
              <div key={f.q}>
                <h3>{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </section>
        </div>
        <aside className="side glass">
          <h2>Try next</h2>
          <ToolList tools={related(t)} plain />
        </aside>
      </div>
    </article>
  );
}
