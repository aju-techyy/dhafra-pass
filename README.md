# Dhafra Pass · دفتر الظفرة

A digital passport for Al Dhafra (Abu Dhabi) where **stamps come from people, not places**. Each stamp is earned face to face from a local host's rotating code, unlocks that host's story and keeps the visitor connected to them.

Built by team **2Stacked** for the Tatweer Hackathon, Edition 2 (Track 2: Community).

> All hosts, stories and numbers in the demo data are **samples** and are labelled "Sample" in the app. No real partnerships or impact figures are claimed.

## Stack

Next.js 16 (App Router, TypeScript strict) · Tailwind CSS v4 (design tokens in `app/globals.css`) · shadcn/ui (Radix) · next-intl (English + Arabic, RTL) · Supabase (Postgres, Auth, Storage, RLS) · zod · Vitest · Playwright · Vercel (Mumbai `bom1`).

## Run it locally (Windows PowerShell)

Requires Node.js 22+ (developed on Node 24).

```powershell
cd "D:\Aju\Tatweer Hackathon\dhafra-pass"
npm install
Copy-Item .env.example .env.local   # then fill in the values
npm run dev
```

Open http://localhost:3000. Phone cameras need HTTPS: test phones on the deployed URL, or run `npm run dev -- --experimental-https`.

### Environment variables

See `.env.example`. `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`) are browser-safe. `SUPABASE_SECRET_KEY` (`sb_secret_...`) and `VISITOR_CODE_SECRET` are **server only**. Never commit `.env.local`.

Generate a random secret:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## Scripts

| Command                       | What it does                                                                                                            |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                 | Development server                                                                                                      |
| `npm run build` / `npm start` | Production build / serve                                                                                                |
| `npm run lint`                | ESLint                                                                                                                  |
| `npm run typecheck`           | TypeScript, no emit                                                                                                     |
| `npm run format`              | Prettier                                                                                                                |
| `npm test`                    | Unit tests (Vitest)                                                                                                     |
| `npm run test:e2e`            | Browser smoke tests (Playwright; builds and starts the app on port 3100). First time: `npx playwright install chromium` |

## Demo-day checklist

- [ ] Supabase → Authentication → Rate Limits: raise the **anonymous sign-ins per IP** limit (the whole audience may share one Wi-Fi IP).
- [ ] `/api/heartbeat` on the live URL returns `{"ok":true}`; Uptime Robot shows "Up".
- [ ] Host phones: clock set automatically (codes tolerate about ±60 s of drift), screen brightness up.
