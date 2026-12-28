import { site } from '@/site.config';
import { categories, toolsIn } from '@/tools/registry';
export const dynamic = 'force-static';
/** A plain list for AI assistants. Google does not use it, but some other assistants and agents read it. */
export function GET() {
  return new Response(
    `# ${site.name}\n\n> ${site.description} Free, with no account.\n\n${categories
      .map(
        (c) =>
          `## ${c.name}\n\n${toolsIn(c.id)
            .map(
              (t) =>
                `- [${t.name}](${site.url}/tools/${t.slug}): ${t.description}${t.limit ? ` ${t.limit}` : ''}`,
            )
            .join('\n')}`,
      )
      .join('\n\n')}\n`,
    { headers: { 'content-type': 'text/plain; charset=utf-8' } },
  );
}
