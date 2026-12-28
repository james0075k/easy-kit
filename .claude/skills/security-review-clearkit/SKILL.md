---
name: security-review-clearkit
description: Security and privacy checks specific to Clearkit. Use before a release and for any change to uploads, URL fetching, external programs, AI, headers or logging.
---

# Security and privacy review

Go through the changed code and answer each with a file and line. Report only what you confirmed.

1. **Addresses from visitors.** Is every one fetched through `safeFetch`? It resolves the name, refuses private ranges, and connects to the address it checked, on each redirect too. Try `http://127.0.0.1`, `http://[::1]`, `http://169.254.169.254`, and a redirect to one of them.
2. **Files.** Does the route use `readUpload` (size and real type) and `withFolder` (always deleted)? Are file names kept out of paths and commands?
3. **Programs.** Only through `run()`, with a list of arguments, a time limit and the queue. Never a shell string.
4. **AI.** Document text is untrusted. Keep it inside the user message, give the model no tools, and show its output as text, never as raw HTML. Keep the daily limit.
5. **Browser output.** No `dangerouslySetInnerHTML` with visitor content. Previews of visitor HTML go in a sandboxed iframe.
6. **Logs.** No file names, document text, full addresses with queries, or keys.
7. **Promises.** Does the privacy line on each page still match what the code sends?
8. **Packages.** `npm audit` in both folders. Fix by upgrading, and rerun the tests. The `overrides` in `frontend/package.json` hold patched versions; remove one once the parent package has caught up.

The browser that makes HTML to PDF runs without its own sandbox in Docker. The container (no root, no extra rights, read-only disk) is the barrier, so don't weaken those settings, and don't put secrets in that container that it doesn't need.
