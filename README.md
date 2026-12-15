# Dhafra Pass · دفتر الظفرة

A digital passport for Al Dhafra (Abu Dhabi) where **stamps come from people, not places**. Each stamp is earned face to face from a local host's rotating code, unlocks that host's story and keeps the visitor connected to them.

Built by team **2Stacked** for the Tatweer Hackathon, Edition 2 (Track 2: Community).

> All hosts, stories and numbers in the demo data are **samples** and are labelled "Sample" in the app. No real partnerships or impact figures are claimed.

## How it works

1. **Visitor** opens the web app and starts a passport (one tap, a name, no email).
2. **Host** (paired by an organiser with a one-time QR) taps **Show my stamp**: a QR that changes every 30 seconds, computed on the host's own phone (works offline).
3. Visitor scans it (in-app scanner, the phone camera, or by typing the code under the QR). The server checks the code's HMAC and time window, so a screenshot stops working within about a minute.
4. The stamp lands in the passport and the host's story unlocks.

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

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

### Database (Supabase SQL Editor, in this order)

1. `supabase/migrations/0001_core_schema.sql`
2. `supabase/migrations/0002_rls.sql`
3. `supabase/migrations/0003_storage.sql`
4. `supabase/migrations/0004_heartbeat.sql`
5. `supabase/seed.sql` (towns, categories, events, **sample** hosts and stories)

All files are safe to re-run. Then create an organiser account in Authentication → Users → Add user (auto-confirm) and make it an admin:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'YOUR_EMAIL');
```

## Scripts

| Command                                                 | What it does                                                                                                                                                                     |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                           | Development server                                                                                                                                                               |
| `npm run build` / `npm start`                           | Production build / serve                                                                                                                                                         |
| `npm run lint` · `npm run typecheck` · `npm run format` | Code quality                                                                                                                                                                     |
| `npm test`                                              | Unit tests (stamp codes, claim rules, levels)                                                                                                                                    |
| `npm run test:e2e`                                      | Browser tests incl. the full core loop against the Supabase project in `.env.local` (creates and deletes its own test users/host). First time: `npx playwright install chromium` |

## Security model (short)

- Row-level security on every table; the browser key can't read host secrets, story transcripts, other visitors' stamps or pairing tokens, and can't change roles.
- Stamps, host secrets, pairing and admin writes go through server code that checks the caller first.
- Stamp codes: HMAC-SHA256 per host, 30 s steps, accepted window −2/+1 steps; one stamp per visitor per host per day (Asia/Dubai); 20 claims / 10 min rate limit.

## Keep-alive

`/api/heartbeat` writes one row (at most once a minute). It is pinged by `.github/workflows/keep-alive.yml` (set the repository variable `APP_URL`) and by an Uptime Robot monitor, so the free Supabase project isn't paused.

## Demo-day checklist

- [ ] Supabase → Authentication → Rate Limits: raise the **anonymous sign-ins per IP** limit (the whole audience may share one Wi-Fi IP).
- [ ] `/api/heartbeat` on the live URL returns `{"ok":true}`; Uptime Robot shows "Up".
- [ ] Host phones: clock set automatically (codes tolerate about ±60 s of drift), screen brightness up.
