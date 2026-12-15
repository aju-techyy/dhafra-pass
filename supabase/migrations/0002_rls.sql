-- Dhafra Pass · 0002 row-level security, grants and policies (Phase 1)
-- Principle: RLS is ON for every table, API roles get only the privileges they
-- need, and every write that matters (hosts, stamps, secrets, pairing) goes
-- through server code with the secret key after a server-side check.
-- Safe to re-run.

-- ---------------------------------------------------------------------------
-- 1. RLS on every table (explicit, even though the project auto-enables it)
-- ---------------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.towns           enable row level security;
alter table public.categories      enable row level security;
alter table public.hosts           enable row level security;
alter table public.host_categories enable row level security;
alter table public.host_managers   enable row level security;
alter table public.host_secrets    enable row level security;
alter table public.pairing_tokens  enable row level security;
alter table public.events          enable row level security;
alter table public.stamps          enable row level security;
alter table public.stories         enable row level security;
alter table public.claim_attempts  enable row level security;

-- ---------------------------------------------------------------------------
-- 2. Start from zero privileges for the API roles, then grant precisely
-- ---------------------------------------------------------------------------
revoke all on table
  public.profiles, public.towns, public.categories, public.hosts,
  public.host_categories, public.host_managers, public.host_secrets,
  public.pairing_tokens, public.events, public.stamps, public.stories,
  public.claim_attempts
from anon, authenticated;

-- Public reference data and approved hosts
grant select on public.towns, public.categories, public.events to anon, authenticated;
grant select on public.hosts, public.host_categories to anon, authenticated;

-- Stories: only metadata columns are readable. Transcript, subtitles and audio
-- path are served by the server after it checks the visitor has a stamp.
grant select (id, host_id, title_en, title_ar, duration_s, subtitle_status,
              status, is_sample, sort, created_at)
  on public.stories to anon, authenticated;

-- Signed-in users (anonymous visitors included)
grant select on public.profiles to authenticated;
grant update (display_name, locale) on public.profiles to authenticated;
grant select on public.host_managers to authenticated;
grant select on public.host_secrets to authenticated;
grant select on public.stamps to authenticated;

-- pairing_tokens and claim_attempts: no API access at all (service role only).

-- ---------------------------------------------------------------------------
-- 3. Function privileges
-- ---------------------------------------------------------------------------
-- Internal functions: not callable through the API.
revoke execute on function public.gen_short_id()      from public, anon, authenticated;
revoke execute on function public.gen_host_secret()   from public, anon, authenticated;
revoke execute on function public.handle_new_user()   from public, anon, authenticated;
revoke execute on function public.handle_new_host()   from public, anon, authenticated;
revoke execute on function public.set_stamp_fields()  from public, anon, authenticated;
-- The server (secret key) inserts hosts, which evaluates these column defaults.
grant execute on function public.gen_short_id()        to service_role;
grant execute on function public.gen_host_secret()     to service_role;

-- Policy helpers: used inside RLS policies, so the API roles must keep EXECUTE.
-- They only answer yes/no about the current user.
grant execute on function public.is_admin()           to anon, authenticated;
grant execute on function public.manages_host(uuid)   to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Policies
-- ---------------------------------------------------------------------------

-- profiles: own row; admins read all. Role can't be changed (no UPDATE grant on it).
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Reference data: public read
drop policy if exists towns_read on public.towns;
create policy towns_read on public.towns for select to anon, authenticated using (true);

drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories for select to anon, authenticated using (true);

drop policy if exists events_read on public.events;
create policy events_read on public.events for select to anon, authenticated using (true);

-- hosts: approved hosts are public; admins and the host's own managers see the rest
drop policy if exists hosts_read on public.hosts;
create policy hosts_read on public.hosts
  for select to anon, authenticated
  using (
    status = 'approved'
    or (select public.is_admin())
    or public.manages_host(id)
  );

-- host_categories: visible when the host is visible (the subquery obeys hosts RLS)
drop policy if exists host_categories_read on public.host_categories;
create policy host_categories_read on public.host_categories
  for select to anon, authenticated
  using (exists (select 1 from public.hosts h where h.id = host_id));

-- host_managers: a device sees its own links; admins see all
drop policy if exists host_managers_read on public.host_managers;
create policy host_managers_read on public.host_managers
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- host_secrets: ONLY the host's own managers (read). Not even admins.
drop policy if exists host_secrets_read_managers on public.host_secrets;
create policy host_secrets_read_managers on public.host_secrets
  for select to authenticated
  using (public.manages_host(host_id));

-- stamps: visitors read their own; managers read their host's; admins read all.
-- Inserts happen only in the claim API (service role).
drop policy if exists stamps_read on public.stamps;
create policy stamps_read on public.stamps
  for select to authenticated
  using (
    visitor_id = (select auth.uid())
    or public.manages_host(host_id)
    or (select public.is_admin())
  );

-- stories (metadata columns only, see grants): published stories of visible hosts
drop policy if exists stories_read on public.stories;
create policy stories_read on public.stories
  for select to anon, authenticated
  using (
    (status = 'published' and (host_id is null or exists (select 1 from public.hosts h where h.id = host_id)))
    or (select public.is_admin())
  );

-- pairing_tokens, claim_attempts: RLS on, no policies = no API access.
