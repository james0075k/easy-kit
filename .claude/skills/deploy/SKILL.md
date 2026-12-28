---
name: deploy
description: Release Clearkit to production or prepare a release. Use for hosting, domains, environment variables, launch checks and rollbacks.
---

# Deploy

Follow `docs/DEPLOYMENT.md`. The person approves anything that costs money, changes DNS or goes live. Prepare it, show what will happen, and wait.

1. Both folders: `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, `npm audit --omit=dev`. Then the Playwright tests against the build.
2. Backend first, then `/health`, then the frontend. `NEXT_PUBLIC_*` values are baked in at build time, so changing one needs a new build.
3. On the live site: merge two PDFs, convert a Word file, run OCR, open the site on a phone, and check that `/sitemap.xml` and `/robots.txt` show the real domain and not localhost.
4. Write down the version you'd go back to before you switch.
