import Link from 'next/link';
import { ToolList } from '@/components/ToolCard';
import { getTool, popular } from '@/tools/registry';
export default function NotFound() {
  return (
    <div style={{ paddingTop: '2rem' }}>
      <h1>That page is not here</h1>
      <p className="muted" style={{ margin: '.8rem 0 1.5rem' }}>
        The address may have changed. Look through <Link href="/tools">all tools</Link>, or start with one of
        these.
      </p>
      <ToolList tools={popular.map((s) => getTool(s)!)} />
    </div>
  );
}
