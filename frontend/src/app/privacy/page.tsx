import { pageMeta } from '@/lib/seo';
import { site } from '@/site.config';
import { tools } from '@/tools/registry';
export const metadata = pageMeta(
  'Privacy',
  `What ${site.name} does with your files and data, in plain words.`,
  '/privacy',
);
export default function Privacy() {
  return (
    <article className="prose" style={{ paddingTop: '2rem' }}>
      <h1>Privacy</h1>
      <p className="muted">Last updated 28 December 2026</p>
      <h2>Tools that run in your browser</h2>
      <p>Your files and text stay on your device. They are not sent to us.</p>
      <h2>Tools that use our server</h2>
      <p>
        {tools
          .filter((t) => t.runsOn === 'server')
          .map((t) => t.name)
          .join(', ')}
        .
      </p>
      <p>
        Files are held in a private folder while the job runs and deleted as soon as it ends, whether it works
        or not. Our logs record the time, the type of request and the result. They do not record file names,
        file contents, or the addresses you look up.
      </p>
      <h2>AI tools</h2>
      <p>
        The AI summarizer and Translate PDF send your text to Anthropic, which runs the Claude model.
        Anthropic may keep it for a limited time to prevent misuse. Do not use these two tools for text that
        must not leave your device.
      </p>
      <h2>Other services</h2>
      <p>
        Exchange rates come from ExchangeRate-API, and network owners from the public address registries.
        Those services see our server, not you. The YouTube thumbnail viewer loads pictures straight from
        YouTube, so YouTube sees your IP address.
      </p>
      <h2>Cookies</h2>
      <p>
        We do not set cookies. Your browser remembers one thing for us: whether you chose the light or the
        dark look.
      </p>
      {site.contactEmail && (
        <>
          <h2>Questions</h2>
          <p>
            Write to <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a>.
          </p>
        </>
      )}
    </article>
  );
}
