-- Dhafra Pass · 0006 host tools (Phase 3)
-- Run in the Supabase SQL Editor AFTER 0001–0005 and seed.sql.
-- Adds offerings, rewards, redemptions, private contact numbers and a shared rate
-- limit. Safe to re-run.

-- We decided not to record sales (it would hold up busy hosts), so the purchase
-- achievement from 0005 goes, and so does the table an early draft of this file made.
delete from public.achievements where slug = 'first-purchase';
drop table if exists public.purchases;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.offerings (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.hosts (id) on delete cascade,
  kind text not null check (kind in ('product', 'experience', 'service')),
  title_en text not null check (char_length(title_en) between 1 and 80),
  title_ar text not null check (char_length(title_ar) between 1 and 80),
  description_en text check (description_en is null or char_length(description_en) <= 300),
  description_ar text check (description_ar is null or char_length(description_ar) <= 300),
  price_aed numeric(10, 2) check (price_aed is null or (price_aed > 0 and price_aed <= 10000)),
  photo_path text,
  active boolean not null default true,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists offerings_host_idx on public.offerings (host_id);

-- stamps_required = stamps from THIS host, on different days.
create table if not exists public.rewards (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.hosts (id) on delete cascade,
  title_en text not null check (char_length(title_en) between 1 and 80),
  title_ar text not null check (char_length(title_ar) between 1 and 80),
  stamps_required int not null check (stamps_required between 1 and 30),
  active boolean not null default true,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists rewards_host_idx on public.rewards (host_id);

-- round 1 = first time this visitor gets this reward, round 2 = second, ...
-- The unique key means two phones can never hand out the same round twice.
create table if not exists public.redemptions (
  id uuid primary key default gen_random_uuid(),
  reward_id uuid not null references public.rewards (id) on delete cascade,
  visitor_id uuid not null references public.profiles (id) on delete cascade,
  round int not null check (round > 0),
  confirmed_by uuid not null,
  request_id uuid not null unique,
  created_at timestamptz not null default now(),
  unique (reward_id, visitor_id, round)
);
create index if not exists redemptions_visitor_idx on public.redemptions (visitor_id);

-- WhatsApp number from the online application. Private: hosts is publicly
-- readable, so the number lives in its own table that browsers can't reach.
create table if not exists public.host_contacts (
  host_id uuid primary key references public.hosts (id) on delete cascade,
  phone text not null check (phone ~ '^[1-9][0-9]{7,14}$'),
  created_at timestamptz not null default now()
);

-- Shared rate limit for host tools and online applications.
create table if not exists public.action_attempts (
  id bigint generated always as identity primary key,
  key text not null check (char_length(key) <= 120),
  created_at timestamptz not null default now()
);
create index if not exists action_attempts_key_idx on public.action_attempts (key, created_at desc);

-- True if this key has been used fewer than p_max times in the window (and
-- counts this use). The lock makes simultaneous requests take turns.
create or replace function public.take_attempt(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
declare
  used int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_key, 0));
  delete from public.action_attempts where created_at < now() - interval '1 day';
  select count(*) into used from public.action_attempts
  where key = p_key and created_at > now() - make_interval(secs => p_window_seconds);
  if used >= p_max then
    return false;
  end if;
  insert into public.action_attempts (key) values (p_key);
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Security: RLS on every table; browsers can only read. Every write goes
-- through server code that checks the caller manages the host.
-- ---------------------------------------------------------------------------
alter table public.offerings       enable row level security;
alter table public.rewards         enable row level security;
alter table public.redemptions     enable row level security;
alter table public.host_contacts   enable row level security;
alter table public.action_attempts enable row level security;

revoke all on table
  public.offerings, public.rewards, public.redemptions,
  public.host_contacts, public.action_attempts
from anon, authenticated;

grant select on public.offerings, public.rewards to anon, authenticated;
grant select on public.redemptions to authenticated;
grant all on table
  public.offerings, public.rewards, public.redemptions,
  public.host_contacts, public.action_attempts
to service_role;

revoke execute on function public.take_attempt(text, int, int) from public, anon, authenticated;
grant execute on function public.take_attempt(text, int, int) to service_role;

-- Offerings and rewards: active ones of visible hosts are public; managers and
-- admins also see hidden ones.
drop policy if exists offerings_read on public.offerings;
create policy offerings_read on public.offerings
  for select to anon, authenticated
  using (
    (active and exists (select 1 from public.hosts h where h.id = host_id))
    or public.manages_host(host_id)
    or (select public.is_admin())
  );

drop policy if exists rewards_read on public.rewards;
create policy rewards_read on public.rewards
  for select to anon, authenticated
  using (
    (active and exists (select 1 from public.hosts h where h.id = host_id))
    or public.manages_host(host_id)
    or (select public.is_admin())
  );

-- Redemptions: the visitor, that host's managers, and admins.
drop policy if exists redemptions_read on public.redemptions;
create policy redemptions_read on public.redemptions
  for select to authenticated
  using (
    visitor_id = (select auth.uid())
    or (select public.is_admin())
    or exists (
      select 1 from public.rewards r
      where r.id = reward_id and public.manages_host(r.host_id)
    )
  );

-- host_contacts, action_attempts: RLS on, no policies = no browser access.

-- Make the new tables visible to the API straight away.
notify pgrst, 'reload schema';
