# Clearkit

A website with 189 free tools. `frontend/` is Next.js (App Router, React, TypeScript, plain CSS). `backend/` is Fastify and TypeScript. They are separate npm projects with no shared package.

## How it fits together

- `frontend/src/tools/registry.ts` is the list of tools. Pages, search, sitemap, structured data, `llms.txt` and tests are all built from it.
- `frontend/src/tools/content.ts` writes the steps, questions and privacy line for each tool page.
- `runner` in the registry picks the screen (`components/runners/*`). Each runner looks up its engine by slug in `src/engines/*`. Engines hold the logic and have no React in them.
- Backend routes are in `backend/src/routes/`. The frontend calls them only through `src/lib/api.ts`.
- `frontend/src/site.config.ts` holds the site name and addresses.

## Rules

- Work in the browser when the browser can do it. Use the backend only when it can't.
- `runsOn` and the privacy line are promises to visitors. They must match the code. Never send a file or its text to the backend from a tool marked `browser`.
- State limits plainly in the tool's `limit`. Don't claim something works until a test shows it.
- Colours, fonts and spacing come from the tokens at the top of `globals.css`. Add no hard-coded colours to components.
- Load heavy libraries with `await import()` inside the engine that needs them.
- The backend fetches visitor-supplied addresses only through `lib/safe-fetch.ts`, runs programs only through `run()` in `lib/jobs.ts`, and works on files only inside `withFolder()`.
- Keep keys and secrets in `.env` files. Anything named `NEXT_PUBLIC_` is visible to everyone.
- Text on the site is plain, short and in sentence case. Use British spelling, as the existing pages do.
- Out of scope: card number generators or checkers, fake identities or addresses, and disposable email. Do not add them.

## Before you say a change is done

Run `npm run typecheck` and `npm test` in the folder you changed. For anything visible, run `npm run build` and the matching Playwright tests in `frontend/tests/e2e`, and look at the page at 375px and 1440px in light and dark. Say what you did not test.
