import { pageMeta } from '@/lib/seo';
import { site } from '@/site.config';
export const metadata = pageMeta(
  'Contact',
  `How to reach ${site.name} with a question, an idea or a problem.`,
  '/contact',
);
export default function Contact() {
  return (
    <article className="prose" style={{ paddingTop: '2rem' }}>
      <h1>Contact</h1>
      {site.contactEmail ? (
        <>
          <p style={{ marginTop: '1rem' }}>
            Found a problem, or missing a tool? Write to us and we will read it.
          </p>
          <p>
            <a className="btn main" href={`mailto:${site.contactEmail}`}>
              {site.contactEmail}
            </a>
          </p>
          <p className="muted">
            When something goes wrong, tell us which tool, which browser and what you saw. Please do not send
            private files.
          </p>
        </>
      ) : (
        <p style={{ marginTop: '1rem' }}>A contact address will be added here soon.</p>
      )}
    </article>
  );
}
