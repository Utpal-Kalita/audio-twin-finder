# Audio Twin Finder

An opt-in site to find your Spotify Wrapped Audio Twin. Not affiliated with Spotify. See [prd.md](prd.md).

- `worker/`: Cloudflare Worker API (Hono, D1). Matching logic is in `src/match.ts`.
- `web/`: Next.js static site for Vercel.

## Run locally
```bash
# API
cd worker && npm i
cp .dev.vars.example .dev.vars   # fill ENC_KEY (openssl rand -base64 32) and PEPPER
npm run db:migrate:local && npm run dev       # http://localhost:8787
npm test

# Web
cd web && npm i && cp .env.example .env.local
npm run dev                                   # http://localhost:3000
```
Without an email key, emails are printed to the worker log instead of sent. Without a Turnstile key, the bot check is skipped.

## Deploy (free tiers)
1. `cd worker && npx wrangler d1 create audio_twin`, then put the id in `wrangler.toml`.
2. `npm run db:migrate:remote`
3. `npx wrangler secret put ENC_KEY` (and the same for `PEPPER`, plus optionally `TURNSTILE_SECRET`, `GMAIL_USER` and `GMAIL_APP_PASSWORD`).
4. Set `WEB_ORIGIN` and `SUNSET_DATE` in `wrangler.toml`, then run `npm run deploy`.
5. Import `web/` into Vercel and set `NEXT_PUBLIC_API_URL` (and `NEXT_PUBLIC_TURNSTILE_SITE_KEY`).

## Not built yet
Editing a card from the UI (the API supports it), screenshot upload, the admin/report review page, Login with Spotify.
