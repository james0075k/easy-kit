# EasyKit

**191 free online tools for PDFs, images, text, code, websites, units and everyday sums.** 173 of them run inside your browser, so your files stay on your device. No account needed.

![EasyKit home page in dark mode](docs/images/home-dark.png)

## What's inside

| Group | Tools | Examples |
|---|---|---|
| PDF | 34 | Merge, split, organise, compress, scan to PDF |
| Images | 24 | Convert, HEIC to JPG, resize, crop, compress, rotate |
| Text | 12 | Word counter, case converter, text sorter |
| Website | 29 | Status, speed and SEO checks, page source |
| Developer | 12 | JSON formatter, validator, viewer, JSON to CSV |
| Units | 30 | Length, area, weight, volume, temperature |
| Calculators | 15 | Loan, percentage, discount, margin, age |
| Number and text codes | 24 | Text, binary, hex, ASCII and decimal |
| Everyday | 11 | Hashes, Base64, colours, subtitles |

![The Merge PDF tool](docs/images/tool.png)

## Which tools use a server

These 18 can't run in a browser alone. Everything else does.

- **Documents:** Word, PowerPoint, Excel and HTML to PDF, OCR, Repair PDF, PDF to PDF/A
- **AI:** AI summarizer, Translate PDF (off until you add a key)
- **Website checks:** status, SEO score, speed, ping, page size, page source
- **Look-ups:** currency converter, What is my IP, IP address lookup

Files sent to the server are deleted when the job ends, whether it worked or not.

## Quick start

You need [Node.js](https://nodejs.org) **22.22.2 or newer** (24 is what the automatic checks use). Older versions of 22 fail during `npm install`.

```bash
git clone https://github.com/james0075k/easy-kit.git
cd easy-kit/frontend
npm install
npm run dev
```

Open http://localhost:3000. The 173 browser tools work now.

### Add the server tools

With [Docker Desktop](https://www.docker.com/products/docker-desktop/), from the main folder. It brings LibreOffice, OCR and Chromium along, and the first build downloads several GB.

```bash
docker compose up --build
```

Without Docker, the website checks and look-ups still work:

```bash
cd backend
npm install
npm run dev
```

The document tools then need these programs on your computer: LibreOffice (`soffice`), `qpdf`, Ghostscript (`gs`), `ocrmypdf` with Tesseract, and Chrome (set `CHROMIUM_PATH` in `backend/.env`). A tool whose program is missing says so, and the rest keep working.

### Turn on the AI tools

Copy `backend/.env.example` to `backend/.env`, put a key from https://platform.claude.com in `ANTHROPIC_API_KEY`, and restart the backend. **Each use costs you money.** `AI_DAILY_LIMIT` caps the uses per day, and `CLAUDE_MODEL=claude-haiku-5-5` is the cheaper choice.

Never commit a `.env` file. `.gitignore` already leaves them out.

## Commands

| Where | Command | What it does |
|---|---|---|
| both | `npm run dev` | Runs with live reload |
| both | `npm run typecheck` | Checks the types |
| both | `npm test` | Fast tests. The backend ones need the programs listed above |
| both | `npm run format` | Tidies the code |
| both | `npm run build`, then `npm start` | Runs the production version |
| frontend | `npm run test:e2e` | Tests every page and the file tools in a real browser |

Before the first browser test, run `npx playwright install chromium` and `npm run build`. The 4 tests in `server.spec.ts` are skipped unless the backend is running, and two of them need LibreOffice and qpdf.

## How it's built

| Folder | What it is |
|---|---|
| `frontend/` | The website: Next.js, React, TypeScript and plain CSS |
| `backend/` | The server for the 18 tools above: Fastify and TypeScript |
| `docs/` | [Architecture](docs/ARCHITECTURE.md), [deployment](docs/DEPLOYMENT.md) and [feasibility](docs/FEASIBILITY.md) |
| `PROMPTS.md` | The step-by-step plan for growing the site with Claude Code |
| `CLAUDE.md`, `.claude/skills/` | What Claude Code needs to know about this project |

Every tool is one entry in `frontend/src/tools/registry.ts`. Pages, search, the sitemap and the tests are built from that list. The site name and addresses are in `frontend/src/site.config.ts`.

## Known limits

- PDF to Word keeps tables, pictures and columns, but complex designs will not match exactly. PDF to Excel and PowerPoint keep the text and simple structure.
- Translate PDF returns text, not a copy of the layout.
- Very large files are limited by your device's memory. The server accepts up to 50 MB per file.
- Text already inside a PDF can't be rewritten yet, and you can't ask other people to sign.

## Licence

No licence has been chosen yet, so all rights are reserved for now.

HEIC photos are opened by [libheif](https://github.com/strukturag/libheif) (LGPL), through [libheif-js](https://github.com/catdad-experiments/libheif-js). It is used unchanged and served with its licence.
