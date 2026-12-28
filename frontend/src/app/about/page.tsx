import Link from 'next/link';
import { pageMeta } from '@/lib/seo';
import { site } from '@/site.config';
import { tools } from '@/tools/registry';
const here = tools.filter((t) => t.runsOn === 'browser').length;
export const metadata = pageMeta(
  'About',
  `What ${site.name} is, how it works, and which tools use a server.`,
  '/about',
);
export default function About() {
  return (
    <article className="prose" style={{ paddingTop: '2rem' }}>
      <h1>About {site.name}</h1>
      <p style={{ marginTop: '1rem' }}>
        {site.name} is a set of {tools.length} free tools for small jobs: joining PDFs, resizing pictures,
        tidying code, converting units and more. There is no account and no install.
      </p>
      <h2>How it works</h2>
      <p>
        {here} of the {tools.length} tools run inside your browser. Your file is opened, changed and saved on
        your own device, which is private and also fast, because nothing has to be uploaded.
      </p>
      <p>
        The other {tools.length - here} need software that a browser cannot run, such as an Office converter
        or text recognition, or they need to look something up. Those use our server. Each page says which
        kind it is, just below the tool.
      </p>
      <h2>What we do not do</h2>
      <p>
        We do not sell data, keep your files, or guess passwords. When a tool has a limit, its page tells you.
      </p>
      <p>
        <Link href="/tools">See all tools</Link>
      </p>
    </article>
  );
}
