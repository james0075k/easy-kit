# Feasibility

## Can it be built and run cheaply?

Yes. 173 of the 191 tools run in the visitor's browser, so they cost almost nothing to serve. The other 18 need a server, and 2 of those also need a paid AI.

| Part | What drives the cost | How the project keeps it down |
|---|---|---|
| Website | Static pages and bandwidth | Pages are built once. Each tool loads only its own code |
| Document server | Memory and processor time for LibreOffice, OCR and Chromium | Two heavy jobs at once, a waiting line, time limits, 50 MB per file |
| AI tools | Every request is billed | Off by default, `AI_DAILY_LIMIT` for the whole site, choice of a cheaper model |
| Domain | Yearly fee | |

Start with one backend server with about 2 processors and 4 GB of memory. This is an estimate: measure with your own traffic before paying for more.

## What works, and where the limits are

| Area | State |
|---|---|
| Merge, split, organise, rotate, compress, protect, unlock, sign, redact, crop, edit, forms, compare, number, watermark | Works in the browser |
| JPG to PDF, PDF to JPG, Word, Excel, PowerPoint and Markdown | Works in the browser. PDF to Word also keeps tables, pictures and columns, with our own code (`pdf2docx` was close, but needs AGPL or paid PyMuPDF, a server, and is no longer maintained). Excel and PowerPoint results keep text and simple structure |
| HEIC to JPG and PDF | Works in the browser. A Live Photo gives its still picture, and HDR brightness is not kept |
| Word, PowerPoint, Excel and HTML to PDF, OCR, repair, PDF/A | Needs the backend |
| AI summary, PDF translation | Needs the backend and a Claude API key. Translation gives text, not a copy of the layout |
| Asking other people to sign | Not built. It needs accounts, email and an audit trail |
| Rewriting text already inside a PDF | Not built. It is hard to do well, because PDFs don't store paragraphs |
| Find Facebook ID | Left out. It depends on scraping Facebook |
| Card tools, fake identities, disposable email | Out of scope on purpose |

## Risks to decide on

1. **Search competition.** Large, old sites own words like "merge pdf". A new site should first win narrower searches, for example Nepali and South Asian needs such as wallet charges and Nepali OCR.
2. **Abuse of the server.** Rate limits are per visitor address. Under real attack you also need protection in front, such as Cloudflare.
3. **Rates that go stale.** bKash, Nagad, Rocket and PayPal fees change. Nagad and Rocket start with example figures that you must check yourself.
4. **Rules.** You handle people's documents. Have the privacy policy checked for the countries you serve.
5. **Licences.** Ghostscript is under the AGPL. Running it unchanged as a separate program is common, but get advice before changing it or selling the backend as a product.
6. **HEIC photos.** The decoder, libheif, is under the LGPL. It is served unchanged as separate files with its licence, in `/heif`. The format itself (HEVC) is covered by patents, so get advice before launch, above all if the site earns money. `libheif-js` 1.23.7 also carries an older HEVC part, libde265 1.0.15, which has known security faults. It only runs inside the visitor's own browser, in a worker that ends after each photo, but build a copy with a current libde265 before launch.
7. **Income.** Ads slow pages and weaken the privacy promise. Decide early between ads, a paid tier for heavy use, and donations.
