-- Dhafra Pass · 0009 living community archive (Phase 5)
-- Run in the Supabase SQL Editor AFTER 0008, and just BEFORE deploying the
-- Phase 5 code. Adds story listens and a "translated" mark on stories, and
-- switches on the achievement "Heard 5 stories". Safe to re-run.

-- ---------------------------------------------------------------------------
-- Which stories a visitor has heard (or read). Once per story.
-- ---------------------------------------------------------------------------
create table if not exists public.story_listens (
  visitor_id uuid not null references public.profiles (id) on delete cascade,
  story_id uuid not null references public.stories (id) on delete cascade,
  first_listened_at timestamptz not null default now(),
  primary key (visitor_id, story_id)
);
create index if not exists story_listens_story_idx on public.story_listens (story_id);

-- True when the English text started as a machine translation. It is shown as
-- "translated", and only after a person has approved it. Browsers can't read the
-- column (0002 grants the readable ones by name); the server passes it on.
alter table public.stories
  add column if not exists subtitle_translated boolean not null default false;

-- ---------------------------------------------------------------------------
-- Security: visitors read their own listens. Writing goes through server code
-- that checks the stamp first, so nobody can award themselves the achievement.
-- ---------------------------------------------------------------------------
alter table public.story_listens enable row level security;

revoke all on table public.story_listens from anon, authenticated;
grant select on public.story_listens to authenticated;
grant all on table public.story_listens to service_role;

drop policy if exists story_listens_read_own on public.story_listens;
create policy story_listens_read_own on public.story_listens
  for select to authenticated
  using (visitor_id = (select auth.uid()));

-- It can be earned now, so it is shown.
update public.achievements set active = true where slug = 'five-stories';

-- Make the new table and column visible to the API straight away.
notify pgrst, 'reload schema';

-- Check: one row, every value true.
select
  to_regclass('public.story_listens') is not null as story_listens,
  (select relrowsecurity from pg_class
   where oid = 'public.story_listens'::regclass) as row_security_on,
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'stories'
            and column_name = 'subtitle_translated') as translated_mark,
  (select active from public.achievements where slug = 'five-stories') as five_stories_on;
