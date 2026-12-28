import Link from 'next/link';
import type { Tool } from '@/tools/types';
import { ToolIcon } from './Icon';
export const ToolCard = ({ tool, plain, onClick }: { tool: Tool; plain?: boolean; onClick?: () => void }) => (
  <Link
    className={`tool c-${tool.category}`}
    href={`/tools/${tool.slug}`}
    prefetch={false}
    onClick={
      // Pages made on the server have no handler. A new tab is a new page, so nothing should wait for this one.
      onClick &&
      ((e) => {
        if (!(e.ctrlKey || e.metaKey || e.shiftKey)) onClick();
      })
    }
  >
    <ToolIcon {...tool} />
    <span>
      <b>{tool.name}</b>
      {!plain && <small>{tool.description}</small>}
    </span>
  </Link>
);
export const ToolList = ({ tools, plain }: { tools: Tool[]; plain?: boolean }) => (
  <ul className="tools">
    {tools.map((t) => (
      <li key={t.slug}>
        <ToolCard tool={t} plain={plain} />
      </li>
    ))}
  </ul>
);
