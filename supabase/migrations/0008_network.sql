-- Dhafra Pass · 0008 local opportunity network (Phase 4)
-- Run in the Supabase SQL Editor AFTER 0007, and BEFORE deploying the Phase 4 code.
-- Adds interests, follows, and enquiries/bookings with messages. Only adds
-- things; nothing existing is changed. Safe to re-run.

-- ---------------------------------------------------------------------------
-- Interests: categories a visitor picked (optional), used to order /discover
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists interests uuid[] not null default '{}';
alter table public.profiles drop constraint if exists profiles_interests_max;
alter table public.profiles
  add constraint profiles_interests_max check (cardinality(interests) <= 12);
grant update (interests) on public.profiles to authenticated; -- own row only (0002)

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.follows (
  visitor_id uuid not null references public.profiles (id) on delete cascade,
  host_id uuid not null references public.hosts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (visitor_id, host_id)
);
create index if not exists follows_host_idx on public.follows (host_id);

-- A question or a booking request, with its first message. Replies are in
-- enquiry_messages. The offering's name is copied, so the visitor still sees what
-- they asked about after the host renames or hides it.
create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null references public.profiles (id) on delete cascade,
  host_id uuid not null references public.hosts (id) on delete cascade,
  offering_id uuid references public.offerings (id) on delete set null,
  offering_title_en text check (offering_title_en is null or char_length(offering_title_en) <= 80),
  offering_title_ar text check (offering_title_ar is null or char_length(offering_title_ar) <= 80),
  kind text not null check (kind in ('question', 'booking')),
  message text not null default '' check (char_length(message) <= 1000),
  preferred_date date,
  party_size int check (party_size between 1 and 50),
  status text not null default 'new' check (status in ('new', 'replied', 'closed')),
  visitor_unread boolean not null default false,
  host_unread boolean not null default true,
  last_message_at timestamptz not null default now(),
  request_id uuid not null unique,        -- the same message sent twice is kept once
  created_at timestamptz not null default now(),
  constraint enquiries_kind_fields check (
    (kind = 'question' and message <> '' and preferred_date is null and party_size is null)
    or (kind = 'booking' and preferred_date is not null and party_size is not null)
  )
);
create index if not exists enquiries_visitor_idx on public.enquiries (visitor_id, last_message_at desc);
create index if not exists enquiries_host_idx on public.enquiries (host_id, last_message_at desc);

create table if not exists public.enquiry_messages (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  from_host boolean not null,             -- which side wrote it, set by the server
  sender_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(body) between 1 and 1000),
  request_id uuid not null unique,
  created_at timestamptz not null default now()
);
create index if not exists enquiry_messages_thread_idx on public.enquiry_messages (enquiry_id, created_at);

-- Every reply updates its conversation in the same step: status, the other side's
-- "new" mark and the time. A closed conversation takes no more messages.
create or replace function public.on_enquiry_message()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  current_status text;
begin
  select status into current_status from public.enquiries
  where id = new.enquiry_id for update;
  if current_status = 'closed' then
    raise exception 'enquiry_closed';
  end if;
  new.created_at := clock_timestamp();
  update public.enquiries set
    status = case when new.from_host then 'replied' else 'new' end,
    visitor_unread = visitor_unread or new.from_host,
    host_unread = host_unread or not new.from_host,
    last_message_at = new.created_at
  where id = new.enquiry_id;
  return new;
end;
$$;

drop trigger if exists enquiry_messages_before_insert on public.enquiry_messages;
create trigger enquiry_messages_before_insert
  before insert on public.enquiry_messages
  for each row execute function public.on_enquiry_message();

revoke execute on function public.on_enquiry_message() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Security: RLS on every table; browsers can only read. Every write goes
-- through server code that checks who is asking.
-- ---------------------------------------------------------------------------
alter table public.follows          enable row level security;
alter table public.enquiries        enable row level security;
alter table public.enquiry_messages enable row level security;

revoke all on table public.follows, public.enquiries, public.enquiry_messages
from anon, authenticated;

grant select on public.follows to authenticated;
grant select (id, visitor_id, host_id, offering_id, offering_title_en,
              offering_title_ar, kind, message, preferred_date, party_size,
              status, visitor_unread, host_unread, last_message_at, created_at)
  on public.enquiries to authenticated;
grant select (id, enquiry_id, from_host, body, created_at)
  on public.enquiry_messages to authenticated;
grant all on table public.follows, public.enquiries, public.enquiry_messages
to service_role;

drop policy if exists follows_read_own on public.follows;
create policy follows_read_own on public.follows
  for select to authenticated
  using (visitor_id = (select auth.uid()));

-- Conversations are private: the visitor and that host's phones. No rule for
-- admins, on purpose.
drop policy if exists enquiries_read on public.enquiries;
create policy enquiries_read on public.enquiries
  for select to authenticated
  using (visitor_id = (select auth.uid()) or public.manages_host(host_id));

-- The subquery obeys the rule above.
drop policy if exists enquiry_messages_read on public.enquiry_messages;
create policy enquiry_messages_read on public.enquiry_messages
  for select to authenticated
  using (exists (select 1 from public.enquiries e where e.id = enquiry_id));

-- Make the new tables visible to the API straight away.
notify pgrst, 'reload schema';

-- Check: one row, every value true.
select
  to_regclass('public.follows') is not null as follows,
  to_regclass('public.enquiries') is not null as enquiries,
  to_regclass('public.enquiry_messages') is not null as messages,
  (select bool_and(relrowsecurity) from pg_class
   where oid in ('public.follows'::regclass, 'public.enquiries'::regclass,
                 'public.enquiry_messages'::regclass)) as row_security_on;
