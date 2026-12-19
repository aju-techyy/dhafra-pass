# Dhafra Pass · دفتر الظفرة

A digital passport for Al Dhafra (Abu Dhabi) where **stamps come from people, not places**. Each stamp is earned face to face from a local host's rotating code, unlocks that host's story and keeps the visitor connected to them.

Built by team **2Stacked** for the Tatweer Hackathon, Edition 2 (Track 2: Community).

> All hosts, stories and numbers in the demo data are **samples** and are labelled "Sample" in the app. No real partnerships or impact figures are claimed.

## How it works

1. **Visitor** opens the web app and starts a passport (one tap, a name, no email).
2. **Host** (paired by an organiser with a one-time QR) taps **Show my stamp**: a QR that changes every 30 seconds, computed on the host's own phone (works offline).
3. Visitor scans it (in-app scanner, the phone camera, or by typing the code under the QR). The server checks the code's HMAC and time window, so a screenshot stops working within about a minute.
4. The stamp lands in the passport and the host's story unlocks, along with any collection, achievement or level it completes.

5. The visitor shows **their** code (Me → Show my code). The host taps **Scan visitor** to hand over a reward the visitor has earned ("3 stamps for a free karak"), so people have a reason to come back.

6. **Staying in touch:** visitors find hosts on **Discover** (by category and town), follow them, ask questions and request bookings. Hosts reply from their own phone. Phone numbers are never shown.

7. **Stories:** hosts tell their stories in their own voice or in writing. An organiser can also add one for them. Every story a host sends in is reviewed at `/admin/stories` before anyone sees it, and English subtitles are shown only after a person has approved them. A stamp unlocks the story; playing it or opening its text counts towards "Heard 5 stories".

**Try it without a host nearby:** `/en/try` shows the live code of one **sample** host. Open the app on a phone, or in a second tab if there is no phone, and collect a real stamp.

**The live board:** `/en/impact` shows stamps, people met by town and category, visitors who came back, young hosts, stories heard and stamps per event, and updates by itself when a stamp is collected. It never shows who the visitor was. Stamps from sample hosts are never added to real ones: they have their own view under a "Sample data" banner.

**Becoming a host:** an organiser adds the host (one at a time, or a whole CSV list at `/admin/hosts/import`), or the host (or a family member) applies at `/host/apply` and waits for approval. The organiser then pairs the host's phone with a QR shown in person (one-time, 15 minutes) or a link sent by WhatsApp (one-time, 24 hours). Hosts manage their own photo, offerings, rewards and voice stories; every new story waits until an organiser publishes it.

**Without signal:** the host's stamp screen opens and keeps rotating offline. A visitor's scan is saved on their phone, shown as "Waiting to sync", and added when the phone is back online (within 24 hours, at most 5 a day, marked "Synced later").

**No signal and no kept page:** pages that need signal (messages, discover, ...) show "You're offline" with what this phone can still open, and open by themselves when the connection is back. The app can be installed: Chrome and Edge show **Add to my phone** on the Me page and the host home; on an iPhone use Share → Add to Home Screen.

## Stack

Next.js 16 (App Router, TypeScript strict) · Tailwind CSS v4 (design tokens in `app/globals.css`) · shadcn/ui (Radix) · next-intl (English + Arabic, RTL) · Supabase (Postgres, Auth, Storage, RLS) · zod · Serwist (service worker) · Vitest · Playwright · Vercel (Mumbai `bom1`).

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
6. `supabase/migrations/0005_progress.sql` (collections and achievements, with their data)
7. `supabase/migrations/0006_host_tools.sql` (offerings, rewards, applications)
8. `supabase/migrations/0007_sample_hosts.sql` (11 more **sample** hosts, and **sample** offerings and rewards; the result lists every category and town with "ok")
9. `supabase/migrations/0008_network.sql` (interests, follows, questions and bookings; the result is one row, all true). Run it **before** deploying the code that uses it
10. `supabase/migrations/0009_story_archive.sql` (stories heard, and the "translated" mark; the result is one row, all true). Run it **before** deploying the code that uses it
11. `supabase/migrations/0010_impact.sql` (the totals for the live board; the result is one row, all true). Run it **before** deploying the code that uses it
12. `supabase/migrations/0011_heartbeat_lockdown.sql` (no browser access to the keep-alive table; the result is one row, all true)

All files are safe to re-run. Then create an organiser account in Authentication → Users → Add user (auto-confirm) and make it an admin:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'YOUR_EMAIL');
```

## Keep your passport (email and Google)

A passport starts with one tap and no sign-up. To open it on another phone, the visitor links an email or a Google account to it. Each option appears only when its flag is `true`.

**Both:** in Supabase → Authentication → URL Configuration, set the Site URL to the live address and add these Redirect URLs: `http://localhost:3000/api/auth/callback` and `https://<your-domain>/api/auth/callback`.

**Email** (`NEXT_PUBLIC_EMAIL_LINK_ENABLED=true`): set up custom SMTP (Authentication → Emails → SMTP Settings), then paste the two designed templates. Their pictures are served from `public/email/`, so deploy first. No other Supabase email is used.

| Supabase template    | File                                 | Subject              |
| -------------------- | ------------------------------------ | -------------------- |
| Change email address | `supabase/email-templates/keep.html` | `Keep every stamp`   |
| Magic link or OTP    | `supabase/email-templates/open.html` | `Open your passport` |

**Google** (`NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true`): create a Google OAuth web client with the redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`, add its ID and secret under Authentication → Sign In / Providers → Google, and turn on **Allow manual linking**. Publishing the Google app needs a privacy policy link: use `https://<your-domain>/en/privacy`, and set `NEXT_PUBLIC_CONTACT_EMAIL` so the page shows who to write to.

## Machine drafts of subtitles (optional, off by default)

With `TRANSLATE_API_KEY` set (a Google Cloud key with the Cloud Translation API enabled), organisers get a **Machine draft** button on stories that have Arabic text and no English yet. Without the key the button isn't shown. Only the story's text is sent, with the host's name, phone numbers and emails taken out first. Other people's names inside a story can't be recognised automatically, so check the text before using it. A draft is never shown to visitors until a person approves it, and then it is labelled "translated".

## Scripts

| Command                                                 | What it does                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                           | Development server                                                                                                                                                                                                                                                                                                                      |
| `npm run build` / `npm start`                           | Production build / serve                                                                                                                                                                                                                                                                                                                |
| `npm run lint` · `npm run typecheck` · `npm run format` | Code quality                                                                                                                                                                                                                                                                                                                            |
| `npm test`                                              | Unit tests (stamp and visitor codes, claim rules, progress engine, rewards, amounts, message and booking rules, stories heard, translation privacy, host lists from CSV, collection and achievement rules, the try-it code, impact totals, and visitor, host and admin access)                                                          |
| `npm run test:e2e`                                      | Browser tests (core loop, collections, offline, second phone, host tools, applications, discover, follows, messages, bookings, story review, try-it, live board, CSV import, organiser forms) against the Supabase project in `.env.local` (creates and deletes its own test users/host). First time: `npx playwright install chromium` |

## Security model (short)

- Row-level security on every table; the browser key can't read host secrets, story transcripts, other visitors' stamps or pairing tokens, and can't change roles.
- Stamps, host secrets, pairing and admin writes go through server code that checks the caller first.
- Collections and achievements are worked out and stored by the server; visitors can only read their own.
- Every host and admin page, data function and action checks the caller itself; `host-access.test.ts` and `admin-access.test.ts` run all of them as outsiders.
- A visitor's code is signed by the server. Rewards are redeemed only by server code, after checking the signature, that the phone manages an approved host, that the stamps are there, and that it isn't a host's own account.
- A conversation can be read only by its visitor and that host's paired phones (row-level security). There is no rule for organisers and no organiser screen for it. Messages are length-limited and rate-limited, and the same message sent twice is kept once.
- An applicant's WhatsApp number is in its own table that browsers can't read.
- Stories heard are recorded only by server code, after checking the visitor has that host's stamp; each visitor can read only their own.
- `/try` can only show the code of one fixed host, and only while that host is marked as a sample: the server takes no input and checks the mark twice. Every real host's code stays on their own phone.
- The board reads one database function that returns totals only; the browser key still can't read stamps. The live message is empty, so a fake one can't put anything on the board.
- Uploaded photos and recordings are checked by their content, and recordings play only through short-lived signed links.
- A sign-in link never replaces the passport on a phone that didn't ask for it.
- Every address sends the same security headers (`next.config.ts`), checked by a browser test: no framing, camera and microphone for this site only, no location.
- A host's key is given only to a signed-in phone that manages that host (`/api/host/secret`), checked by server code and again by row-level security.
- Stamp codes: HMAC-SHA256 per host, 30 s steps, accepted window −2/+1 steps; one stamp per visitor per host per day (Asia/Dubai); 20 claims / 10 min rate limit.

## Keep-alive

`/api/heartbeat` writes one row (at most once a minute). It is pinged by `.github/workflows/keep-alive.yml` (set the repository variable `APP_URL`) and by an Uptime Robot monitor, so the free Supabase project isn't paused.

## Demo-day checklist

- [ ] Supabase → Authentication → Rate Limits: raise the **anonymous sign-ins per IP** limit (the whole audience may share one Wi-Fi IP).
- [ ] `/api/heartbeat` on the live URL returns `{"ok":true}`; Uptime Robot shows "Up".
- [ ] Host phones: open the host home once on Wi-Fi and wait for "Ready to use without signal".
- [ ] Host phones: clock set automatically (codes tolerate about ±60 s of drift), screen brightness up.
- [ ] Big screen: open `/en/impact` and wait for the green "Live".
