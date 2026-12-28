# Architecture

```mermaid
flowchart LR
  V[Visitor's browser] -->|pages, code| F[Frontend: static pages on a CDN]
  V -->|171 tools run here| V
  V -->|18 tools| B[Backend: Fastify in Docker]
  B --> P[LibreOffice, qpdf, Ghostscript, OCRmyPDF, Chromium]
  B -->|2 AI tools| C[Claude API]
  B -->|website, currency and IP tools| I[Public internet, through safeFetch]
```

## Decisions

| Decision                                             | Why                                                                 | What it costs                                       |
| ---------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------- |
| Do the work in the browser first                     | Private, quick, nearly free                                         | Very large files are limited by the device's memory |
| One registry for all tools                           | Pages, search, sitemap, structured data and tests can't drift apart | One large file                                      |
| Separate frontend and backend                        | The site stays up when the backend is down, and each scales alone   | Two deployments and CORS                            |
| No database, no accounts                             | Nothing to leak and nothing to maintain                             | No history, no saved files, no signing requests     |
| Plain CSS with tokens                                | Small download, whole look in one place                             | No utility classes                                  |
| Work done during the request, with a queue in memory | Simple and enough for a start                                       | A restart drops jobs that are running               |

## A server job, step by step

1. The browser sends the file to `/v1/...`. The rate limit is checked.
2. `readUpload` checks the size and the real file type.
3. The queue starts it, or makes it wait. When the line is too long the visitor gets a clear "busy" answer.
4. A private temporary folder is made. The program runs without a shell, with its web access pointed at a dead address, and with a time limit.
5. The result is sent and the folder is deleted, whether the job worked or not.

## When to change the design

- **Heavy jobs often wait:** add backend copies behind a load balancer. The rate limits and the AI daily limit are counted in each copy's memory, so move them to Redis at the same time. The codes that connect a phone in Scan to PDF (`routes/pair.ts`) are also in memory, so both devices must reach the same copy until those move too.
- **Jobs take longer than about a minute:** move to job ids with a Redis queue and separate workers.
- **You need accounts, payments or signing requests:** add PostgreSQL and a sign-in service then, not before.
- **Pages in more languages:** add a language part to the address, `hreflang`, and human-checked translations.
