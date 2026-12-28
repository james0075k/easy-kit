---
name: testing
description: How to test Clearkit. Use when adding tests, fixing a failing test, checking a release, or deciding what a change needs.
---

# Testing

| Layer | Where | Use it for |
|---|---|---|
| Engines | `frontend/tests/engines.test.ts` | Logic with known answers: text, units, sums, hashes |
| Browser | `frontend/tests/e2e/` | Pages, files in and out, keyboard, phone width |
| Backend | `backend/tests/` | Routes with the real programs, blocked addresses, limits, AI with a stand-in server |

- Take expected values from an outside source such as a standard, a published test vector or a hand calculation. Don't copy what the code printed.
- For file tools, open the result. Check page count, text, size or type. For privacy tools (redact, remove pages) search the raw file for what should be gone.
- Test one bad input for each new tool: wrong type, damaged file, empty, very large.
- Browser tests run against the production build. Run `npm run build` first, and restart `npm start` if it was already running, or pages load old files.
- Never call paid or outside services in tests. Copy the pattern in `backend/tests/ai.test.ts`.
- When a test fails, find the cause. Don't loosen, skip or delete the test to get green. Re-run only the failing test while fixing, then the whole file.
- CI needs no secrets. If a test needs one, it is the wrong test.
