# Deployment

Backend first, because the frontend needs its address.

## 1. Before you start

- Choose the name and domain, and check that both are free to use. Change `frontend/src/site.config.ts` and the logo in `components/Icon.tsx`.
- Put the project in a private GitHub repository. `.gitignore` keeps `.env` files out.
- Decide two addresses, for example `example.com` and `api.example.com`.

## 2. Backend

Any host that runs a Dockerfile works, for example Render, Railway, Fly.io, Google Cloud Run or your own server. Start with about 4 GB of memory.

- Root folder: `backend`. It builds from `backend/Dockerfile`.
- Health check: `/health`.
- Environment:

| Name | Value |
|---|---|
| `ALLOWED_ORIGINS` | `https://example.com,https://www.example.com` |
| `TRUST_PROXY` | The number of proxies in front, usually `1`. If it is too low, all visitors share one rate limit. If it is too high, visitors can fake their address |
| `ANTHROPIC_API_KEY` | Only for the AI tools. Set a spending limit in the Claude Console too |
| `CLAUDE_MODEL`, `AI_DAILY_LIMIT` | Your choice of model and daily cap |

Many hosts set `PORT` themselves, and the server follows it. On your own server, use `docker compose up -d --build` and put Caddy or Nginx in front for HTTPS.

Open `https://api.example.com/health`. It should answer `{"ok":true,...}`.

## 3. Frontend

Vercel is the simplest. Any host that runs Next.js works.

- Root folder: `frontend`. Build command: `npm run build`.
- Environment, set **before** the build because the values are built in:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://example.com` |
| `NEXT_PUBLIC_API_URL` | `https://api.example.com` |
| `NEXT_PUBLIC_CONTACT_EMAIL` | A public address for visitors |

Check the host's plan rules. Some free plans don't allow commercial use, and ads count as commercial.

## 4. Check the live site

- [ ] Merge two PDFs. Convert a Word file. Run OCR. Summarise a PDF if AI is on.
- [ ] `/sitemap.xml` and `/robots.txt` show your domain, not localhost.
- [ ] A shared link shows its picture.
- [ ] Lighthouse on a phone profile for the home page and one PDF tool.
- [ ] Security headers on https://securityheaders.com.
- [ ] Privacy, contact and about pages say what is true for you.

## 5. Tell search engines

Add the domain to Google Search Console and Bing Webmaster Tools, and submit the sitemap in both. New sites often wait weeks for steady traffic. Nobody can promise a position.

## 6. After launch

- Watch `/health` with an uptime service. Watch memory, 5xx answers and how often "busy" appears.
- Each month: `npm audit`, package updates, wallet and PayPal rates.
- Roll back by redeploying the last good version. There is no database to undo.
