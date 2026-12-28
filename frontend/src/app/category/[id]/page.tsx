import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { JsonLd } from '@/components/JsonLd';
import { ToolList } from '@/components/ToolCard';
import { listGraph, pageMeta } from '@/lib/seo';
import { categories, getCategory, toolsIn } from '@/tools/registry';
type Props = { params: Promise<{ id: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => categories.map((c) => ({ id: c.id }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = getCategory((await params).id)!;
  return pageMeta(
    `${c.name}, free online`,
    `${c.description} ${toolsIn(c.id).length} free tools, no account needed.`,
    `/category/${c.id}`,
    true,
  );
}
export default async function CategoryPage({ params }: Props) {
  const c = getCategory((await params).id);
  if (!c) notFound();
  const list = toolsIn(c.id),
    here = list.filter((t) => t.runsOn === 'browser').length;
  return (
    <>
      <JsonLd data={listGraph(c.name, `/category/${c.id}`, list)} />
      <nav aria-label="Breadcrumb">
        <ol className="crumbs">
          <li>
            <Link href="/">Home</Link>
          </li>
          <li aria-current="page">{c.name}</li>
        </ol>
      </nav>
      <h1>{c.name}</h1>
      <p className="muted" style={{ marginTop: '.6rem', fontSize: 'var(--t-l)', maxWidth: '62ch' }}>
        {c.description}{' '}
        {here === list.length
          ? 'All of them run in your browser.'
          : `${here} of these ${list.length} tools run in your browser. The others use our server and say so on their page.`}
      </p>
      <section className="group glass">
        <ToolList tools={list} />
      </section>
    </>
  );
}
