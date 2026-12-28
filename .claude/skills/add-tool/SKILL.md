---
name: add-tool
description: Add a new tool to the EasyKit website, or change what an existing tool does. Covers the registry, engine, page text, icon and tests.
---

# Add a tool

1. **Check it belongs.** Search `frontend/src/tools/registry.ts` for the same job under another name. If one exists, improve it or add `keywords`. A second page for the same job competes with the first in search. Don't add the kinds listed as out of scope in `CLAUDE.md`.
2. **Pick a runner.** Prefer the simplest that fits:

   | Job | `runner` | Where the logic goes |
   |---|---|---|
   | Files in, files out | `files` | `src/engines/files/pdf.ts`, `office.ts` or `image.ts`, as a `FileEngine` |
   | Text in, text out | `text` | `src/engines/text/*.ts`, as a `TextEngine` |
   | A sum from a few fields | `calc` | `src/engines/calc.ts` |
   | Units with fixed ratios | `unit` | `src/engines/units.ts` |
   | Needs its own screen | `custom` | a component in `components/runners/custom.tsx`, listed in `CustomRunner.tsx` and `tests/e2e/custom-slugs.ts` |

3. **Add the registry row.** Slug is lowercase with hyphens and never changes once live. The description is one sentence that says what it does, because it is also the search description. Set `accepts` so that dropping a file on the home page suggests it. Set `runsOn: 'server'` if anything leaves the device. Write a `limit` if visitors could expect more than it does.
4. **Write the engine.** Validate input and throw an `Error` whose message tells the visitor what to fix. Import heavy libraries with `await import()`. Use `ctx.progress` for slow work.
5. **Icon.** Use a lucide name, `"JPG>PNG"` for a format pair, or `"HTML>minimize-2"` for a job done to one format. A new format needs a `.k-` colour in `globals.css`. No two tools in a category may share an icon. A file tool that takes several files also goes in `takesMany`. The sprite is rebuilt with `node scripts/build-sprite.mjs` and fails on unknown names.
6. **Page text.** Open the page and read the steps, questions and privacy line made by `content.ts`. Override them there if they don't fit this tool. Add a real worked example when it helps.
7. **Tests.** Add known answers to `tests/engines.test.ts`. For file tools, add a test in `tests/e2e/files.spec.ts` that opens the saved file and checks its content, not only that a download happened. Page checks are automatic.

For a backend tool, also read the rules for the backend in `CLAUDE.md`, use `readUpload` so that the file's real type is checked, and test a broken file and a wrong type.
