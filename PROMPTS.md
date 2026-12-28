# Prompts for Claude Code

Paste one prompt at a time, in order. Open the main project folder in VS Code first, so that Claude Code can read `CLAUDE.md` and the skills.

- Start each prompt in a fresh session, or type `/clear`. It keeps answers sharp and costs less.
- For big ones, press Shift+Tab until plan mode is on. Read the plan before you let it write.
- Commit after each prompt that worked. Then you can always go back.
- Replace the words in `[brackets]`.

**Skills already in the project:** `add-tool`, `design-system`, `seo-geo-aeo`, `testing`, `security-review-easykit`, `deploy`. Claude Code uses them by itself when they fit, or type `/` and the name.

**Worth adding**, both from Anthropic's public lists:

```
/plugin marketplace add anthropics/skills
/plugin install example-skills@anthropic-agent-skills
/plugin install playwright@claude-plugins-official
```

The first set has skills for interface design, graphics, themes and web testing. The second lets Claude Code open your site in a browser and look at it.

---

## Stage 1. Get to know it

### 1. Start and check

```
Read CLAUDE.md, README.md and docs/. Install both folders and start the website and the backend. If a program is missing, tell me exactly how to install it on my computer. Then run the type checks and the fast tests in both folders. Open the home page, one PDF tool and one calculator in the browser. Tell me what works, what doesn't, and what I should do first. Don't change any code.
```

### 2. Feasibility, for your own plan

```
Read docs/FEASIBILITY.md. My visitors are mostly in [Nepal and South Asia], my monthly budget is [amount], and I want to earn from [ads / a paid plan / nothing yet]. Search the web for current hosting prices and for the sites that rank for our main tools. Then rewrite the document for my case: monthly cost at 1,000, 10,000 and 100,000 visits a month with the sums shown, the ten tools where a new site has the best chance, the main risks, and a go or no-go recommendation. Link every price. Mark every estimate as an estimate.
```

### 3. Name and brand

```
(Done: the site is now called EasyKit. Use this only to rename it again.) Suggest 10 names for this site that are short, easy to say in English and Nepali, and not used by another tool site. Search for each one, and say which you could not check. When I choose one, rename the site through site.config.ts, update the logo, share images, manifest and documents, and search the whole project for leftovers. Never use the names, logos or text of iLovePDF or TeamCSB.
```

---

## Stage 2. Design, graphics, fonts and interaction

### 4. Design review

```
Use the design-system skill. Take screenshots of the home page, all tools, one category, merge-pdf, edit-pdf, json-formatter and loan-calculator at 375, 768 and 1440 px, in light and dark. Look at each one as a strict art director. List the ten problems that hurt most, with the screenshot and the reason, best fix first. Fix the ones that need no decision from me, then show before and after.
```

### 5. More glass, still readable

```
Use the design-system skill. I want the site to feel more transparent and glassy: light that shifts gently behind the panes as I scroll or move the pointer, brighter edges, and more depth between layers. Build it only with CSS custom properties, transform and opacity. Keep text contrast at 4.5:1 or better in both themes, keep the reduced-motion and reduced-transparency fallbacks, and keep scrolling smooth on a cheap Android phone. Measure with a performance trace at 4x CPU slowdown before and after, and show me the numbers.
```

### 6. Icon set

```
Use the design-system skill. Redesign the tool icons as one family that keeps the idea of two glass plates. Tools that do similar jobs must be easy to tell apart at 32 px, for example merge, split, extract and organise. First draw 8 sample icons as SVG and show them on a test page in both themes, next to the current ones. After I approve, make the full set through scripts/build-sprite.mjs, keep the sprite under 60 KB compressed, and remove the test page.
```

### 7. Fonts, with proper Nepali

```
Review the typography. Keep Mona Sans and JetBrains Mono for Latin text. Add a Devanagari font under an open licence that suits Mona Sans, served from our own site and loaded only when the page has Devanagari text. Tune line height for both scripts, set a clear type scale as tokens, and check that text doesn't jump while fonts load. Show me the home page and one tool page before and after, with the font download sizes.
```

### 8. Interaction polish

```
Use the design-system skill. Go through the file tools as a first-time visitor: choose, wait, finish, start again, make a mistake. Improve the moments that feel dead or confusing: dragging a file over the page, reordering, progress on slow jobs, the finished state, and errors. After a result, offer the next likely tool and pass the file along, using handOver in lib/files.ts. Everything must work by keyboard and on a phone. Add Playwright tests for the new behaviour.
```

### 9. Share images and graphics

```
Improve the share images made by src/app/og.tsx. Each should show the tool name, its icon and the glass look, and be readable at the small size used in chat apps. Then draw simple SVG pictures for the empty states and the 404 page in the same style. No stock pictures and no made-up statistics.
```

---

## Stage 3. New features

Use the `add-tool` skill for each. Do one per session.

### 10. Any new tool (template)

```
Use the add-tool skill. Add a tool that [what goes in, what comes out]. People would search for it as [words]. First check that we don't have it already, and tell me if it can run fully in the browser. Then build it, test it with real files or known answers, and tell me its honest limits.
```

### 11. iPhone photos (HEIC)

```
Use the add-tool skill. Add HEIC to JPG and HEIC to PDF, working in the browser. Compare the available decoders by licence, size and upkeep, and recommend one before you install it. Load it only on these pages. Keep the photo's rotation right. Offer to remove location data, on by default. Test with real HEIC files that I will put in frontend/tests/files.
```

### 12. Find and redact

```
Extend Redact PDF so I can search for a word, or for patterns such as emails, phone numbers and card numbers, see every match on the page, untick some, and redact the rest. The hidden text must be gone from the saved file. Prove it with tests that search the raw file and its text layer. Warn when a page is a scan with no text to search.
```

### 13. PDF to Word that keeps the layout

```
PDF to Word now keeps text, headings and bold only. Research ways to keep images, tables and columns: in the browser, and on the backend with open-source programs. Test the two best with 5 different PDFs I give you, and show the results side by side with speed and licence. Recommend one, then build it after I agree. Keep the simple browser version for private files.
```

### 14. Translate a PDF and keep its layout

```
Plan first. Translate PDF now returns text only. Add a mode that puts the translation back in the same places on the page: read text blocks with their position and size, translate them in groups with the Claude API and structured output, then cover the old text and draw the new text, shrinking or wrapping it to fit. Support Devanagari shaping properly. Pages where it doesn't fit must be reported, not hidden. Show the estimated cost per page before you build. Test with an English to Nepali document.
```

### 15. Scan with the phone, finish on the computer

```
Plan first. In Scan to PDF on a computer, show a QR code. The phone opens a camera page, and the photos appear on the computer. Prefer a direct WebRTC connection with the backend only introducing the two devices, using one-time codes that expire in 10 minutes. No photo may be stored. Explain what happens on networks where direct connections fail.
```

### 16. Ask others to sign

```
Plan only, no code yet. I want visitors to send a PDF to other people to sign. Cover accounts, PostgreSQL tables, storage with encryption and automatic deletion, emails, reminders, the signing page, a tamper-evident record of who signed and when, and what e-signature law says in [country] with links. Say what a lawyer should check. Split the work into steps that can each go live alone, with a cost for each.
```

### 17. Edit text already in a PDF

```
Edit PDF only adds content on top. Study if we can let people change existing text: which PDFs it works on, what happens with embedded fonts that lack letters, and how the text would reflow. Build a small trial for single-line changes with standard fonts. Show me where it fails, and recommend if we should ship it.
```

### 18. Many files at once, and saved recipes

```
Let visitors chain tools, for example compress, then watermark, then protect, and run the chain on many files. Save recipes in the browser only. Run work in Web Workers so the page stays responsive, limit how many run at once by the device's memory, and let one broken file fail without stopping the rest. Test with 50 files.
```

### 19. Install and work offline

```
Make the site installable, and make the browser tools work without internet after the first visit. Tools that need the server must say so when offline. Updates must reach people on their next visit, without old and new files mixing. Test offline in Playwright, including an update.
```

### 20. Nepali version

```
Plan first. Add Nepali pages under /ne with their own titles and descriptions, hreflang links and a language switch that remembers the choice. Keep translations in one typed file per language, so a missing text fails the build. Draft the Nepali text for the 20 most important tools only, and give me a list to correct. Don't publish pages that nobody has checked.
```

### 21. Try the AI tools for real

```
Use the claude-api skill. The AI routes were tested only against a stand-in server. With my key in backend/.env, first tell me what the test will cost, then test summarise and translate with a short, a long and a Nepali document. Compare claude-opus-5-6 with claude-haiku-5-5 for quality, speed and cost per document. Recommend a default and a daily limit for a budget of [amount] a month.
```

---

## Stage 4. Search and AI answers (SEO, AEO, GEO)

### 22. Search review

```
Use the seo-geo-aeo skill. Review the built site as a search specialist: titles, descriptions, headings, internal links, structured data, sitemap, share images, and what a crawler sees without JavaScript. Look for pages that compete for the same search, and pages too thin to deserve a place. Give me a table with page, problem, fix and effort. Fix the safe ones. Ask me before you merge or remove a page.
```

### 23. Useful content for the best tools

```
Use the seo-geo-aeo skill. For [10 tools], search what people really ask about this job. Improve each page with a direct answer first, a worked example, a small comparison or table when it helps, common mistakes and honest limits. Check every fact and link sources. Each page must teach something the others don't. No filler and no invented numbers.
```

### 24. Speed

```
Measure the production build with Lighthouse on a phone profile: home, all tools, merge-pdf, edit-pdf and word-counter, three runs each. Find what costs the most time and bytes. Reach LCP under 2.5 s, INP under 200 ms and CLS under 0.1, without removing features or the look. Show before and after, and add a size limit to CI so it stays fast.
```

---

## Stage 5. Testing and safety

### 25. Fill the test gaps

```
Use the testing skill. These parts are not tested yet: complex Word, PowerPoint and Excel files to PDF (only one simple file each was tried), HTML to PDF through the website, live exchange rates and IP lookups, the camera, Safari and Firefox, very large files, and PDF/A checked by veraPDF. Add tests where they can run without paid services, and give me a short list to check by hand for the rest. Fix the faults you find and tell me each one.
```

### 26. Accessibility

```
Check every kind of page against WCAG 2.2 AA with axe in Playwright, then by hand with the keyboard only and at 200% zoom: file tools, page picker, PDF editor, signature pad and search. Fix what you find. The editor needs a way to place and move things without dragging. Add the axe checks to CI.
```

### 27. Security

```
Use the security-review-easykit skill on the whole project, then run /security-review. Try to break it on my own computer only: private addresses, redirects, oversized and disguised files, PDFs made to use too much memory, and HTML that tries to read local files. For each real problem, show how it happens, fix it and add a test.
```

### 28. Load

```
Write a load test for the backend on my own computer: 20 visitors converting Word files, 10 running OCR, and 100 checking /health. Report time, memory, errors and how "busy" behaves. Find the largest number of heavy jobs that is safe on [2 processors, 4 GB], set HEAVY_JOBS to it, and write the result in docs/DEPLOYMENT.md.
```

---

## Stage 6. Launch and after

### 29. Final check

```
Use the deploy skill. Run every check in both folders. Read the site as a visitor and as a lawyer would: privacy, contact, about, limits and AI wording must be true. Look for placeholders, localhost addresses, unused code and packages. Check the Nagad, Rocket, bKash and PayPal rates against their official pages and give me the links. End with a list: ready, or what blocks the launch.
```

### 30. Put it online

```
Use the deploy skill and docs/DEPLOYMENT.md. Put the backend on [host] and the frontend on [Vercel], with the domain [example.com]. Prepare everything and give me the exact clicks and commands. Stop and ask me before anything that costs money, changes DNS or goes public. Never print or commit my keys. Then run the live checks and show me the results.
```

### 31. Watching it

```
Set up simple monitoring: uptime for the site and /health, errors from both sides without file names or document text, and visits counted without cookies or personal data. Compare free or cheap services first. Send alerts to [email or Telegram]. Write docs/RUNBOOK.md: what to do when the backend is down, full or under attack, and how to roll back.
```

### 32. Monthly care

```
Update the packages in both folders, one group at a time, and run the tests after each. Run npm audit. Keep the Playwright version in backend/Dockerfile equal to playwright-core. Check that rates and outside services still work. Here is my Search Console export: [file]. Tell me which 5 pages to improve next, and why.
```
