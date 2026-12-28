---
name: seo-geo-aeo
description: Search and AI-answer visibility for Clearkit. Use for titles, descriptions, structured data, internal links, sitemap, page copy, Core Web Vitals, or ranking questions.
---

# Being found in search and in AI answers

Google says its AI features need no special files or markup, and that work on AI visibility is still SEO: https://developers.google.com/search/docs/fundamentals/ai-optimization-guide. So the order of work is: a tool that works, a fast page the crawler can read, clear answers, then links from other sites.

## What the project does already

- Every tool is a static page with its own title, description, canonical address and share image.
- `src/lib/seo.ts` builds JSON-LD (WebApplication, BreadcrumbList, HowTo, FAQPage) from the same text that visitors see.
- `sitemap.ts`, `robots.ts` and `llms.txt` are built from the registry. `llms.txt` is a harmless extra for other AI tools. Google does not use it.

## Rules

- One page per job. Never make pages that differ only by a swapped word. Google treats mass-made pages with little value as spam.
- Answer the question in the first sentence under the heading. Follow with steps, limits and a worked example.
- Structured data must match visible text. Never add ratings, reviews or user numbers that aren't real.
- FAQ and HowTo markup rarely gives special search results now. Keep it because it's true, not for a promised effect.
- Titles stay under about 60 characters with the job first. A test fails at 75.
- Link to related tools where a visitor would need them next.
- Never promise a ranking. Measure in Search Console.

## Checking a change

1. `npm run build`, then read the page with JavaScript off. The heading, answer, steps and questions must be there.
2. Paste the page into https://validator.schema.org.
3. Run Lighthouse on the built site, on a phone profile. Aim for LCP under 2.5 s, INP under 200 ms and CLS under 0.1.
