import Link from 'next/link';
import { Art } from '@/components/Art';
import { ToolList } from '@/components/ToolCard';
import { getTool, popular } from '@/tools/registry';
export default function NotFound() {
  return (
    <>
      <div className="blank">
        <Art name="lost" />
        <div>
          <h1>That page is not here</h1>
          <p className="muted">
            The address may have changed. Look through <Link href="/tools">all tools</Link>, or start with one
            of these.
          </p>
        </div>
      </div>
      <ToolList tools={popular.map((s) => getTool(s)!)} />
    </>
  );
}
