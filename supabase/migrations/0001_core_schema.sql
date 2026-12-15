-- Dhafra Pass · 0001 core schema (Phase 1)
-- Run in the Supabase SQL Editor. Safe to re-run: objects are created only if missing.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Internal helpers (not exposed to API roles; see 0002)
-- ---------------------------------------------------------------------------

-- 10-char random id from a 32-letter alphabet without look-alikes (no l, o, 0, 1).
-- 256 is a multiple of 32, so every letter is equally likely.
create or replace function public.gen_short_id()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'abcdefghijkmnpqrstuvwxyz23456789';
  bytes bytea := extensions.gen_random_bytes(10);
  result text := '';
  i int;
begin
  for i in 0..9 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return result;
end;
$$;

-- 32 random bytes, base64url without padding (43 chars). Used as the HMAC key.
create or replace function public.gen_host_secret()
returns text
language sql
volatile
set search_path = ''
as $$
  select rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'visitor' check (role in ('visitor', 'host', 'admin')),
  display_name text check (display_name is null or char_length(display_name) between 1 and 40),
  locale text not null default 'en' check (locale in ('en', 'ar')),
  created_at timestamptz not null default now()
);

create table if not exists public.towns (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_en text not null,
  name_ar text not null,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_en text not null,
  name_ar text not null,
  icon text not null,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.hosts (
  id uuid primary key default gen_random_uuid(),
  short_id text not null unique default public.gen_short_id()
    check (short_id ~ '^[a-km-np-z2-9]{10}$'),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name_en text not null check (char_length(name_en) between 1 and 80),
  name_ar text not null check (char_length(name_ar) between 1 and 80),
  bio_en text check (bio_en is null or char_length(bio_en) <= 1000),
  bio_ar text check (bio_ar is null or char_length(bio_ar) <= 1000),
  town_id uuid not null references public.towns (id),
  photo_path text,
  is_young boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'approved', 'suspended')),
  is_sample boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists hosts_town_idx on public.hosts (town_id);
create index if not exists hosts_status_idx on public.hosts (status);

create table if not exists public.host_categories (
  host_id uuid not null references public.hosts (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (host_id, category_id)
);

-- One device user can manage several hosts (family stall); a host can have several devices.
create table if not exists public.host_managers (
  host_id uuid not null references public.hosts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (host_id, user_id)
);
create index if not exists host_managers_user_idx on public.host_managers (user_id);

create table if not exists public.host_secrets (
  host_id uuid primary key references public.hosts (id) on delete cascade,
  secret text not null default public.gen_host_secret(),
  created_at timestamptz not null default now()
);

-- Only the SHA-256 hash of a pairing token is stored; the QR carries the raw token.
create table if not exists public.pairing_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  host_id uuid not null references public.hosts (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists pairing_tokens_host_idx on public.pairing_tokens (host_id);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_en text not null,
  name_ar text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,           -- exclusive
  town_id uuid references public.towns (id),
  color_token text not null default 'event-default'
    check (color_token in ('event-liwa', 'event-dhafra', 'event-default')),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table if not exists public.stamps (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null references public.profiles (id) on delete cascade,
  host_id uuid not null references public.hosts (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  step bigint not null,
  scanned_at timestamptz not null,
  claimed_at timestamptz not null default now(),
  stamp_day date not null,                -- set by trigger, Asia/Dubai
  verification text not null check (verification in ('online', 'offline')),
  created_at timestamptz not null default now(),
  unique (visitor_id, host_id, stamp_day)
);
create index if not exists stamps_host_day_idx on public.stamps (host_id, stamp_day);
create index if not exists stamps_visitor_idx on public.stamps (visitor_id, claimed_at desc);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  host_id uuid references public.hosts (id) on delete cascade,
  contributed_by uuid references auth.users (id) on delete set null,
  title_en text not null check (char_length(title_en) between 1 and 120),
  title_ar text not null check (char_length(title_ar) between 1 and 120),
  audio_path text,
  duration_s int check (duration_s is null or duration_s > 0),
  transcript_ar text check (transcript_ar is null or char_length(transcript_ar) <= 5000),
  subtitle_en text check (subtitle_en is null or char_length(subtitle_en) <= 5000),
  subtitle_status text not null default 'none' check (subtitle_status in ('none', 'draft', 'approved')),
  status text not null default 'pending' check (status in ('pending', 'published', 'rejected')),
  is_sample boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists stories_host_idx on public.stories (host_id);

-- Claim rate limiting (20 / visitor / 10 min). Service role only.
create table if not exists public.claim_attempts (
  id bigint generated always as identity primary key,
  visitor_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists claim_attempts_visitor_idx on public.claim_attempts (visitor_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Every new auth user gets a profile. The role is ALWAYS 'visitor' here; host/admin
-- roles are set only by server code with the secret key.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role) values (new.id, 'visitor')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Every new host gets its own HMAC secret.
create or replace function public.handle_new_host()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.host_secrets (host_id) values (new.id)
  on conflict (host_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_host_created on public.hosts;
create trigger on_host_created
  after insert on public.hosts
  for each row execute function public.handle_new_host();

-- Stamp day is always derived on the server (Asia/Dubai), never trusted from a client.
create or replace function public.set_stamp_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.claimed_at := now();
  new.stamp_day := (new.scanned_at at time zone 'Asia/Dubai')::date;
  return new;
end;
$$;

drop trigger if exists stamps_set_fields on public.stamps;
create trigger stamps_set_fields
  before insert on public.stamps
  for each row execute function public.set_stamp_fields();

-- ---------------------------------------------------------------------------
-- Policy helpers (security definer, used INSIDE RLS policies)
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create or replace function public.manages_host(p_host_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.host_managers
    where host_id = p_host_id and user_id = (select auth.uid())
  );
$$;
