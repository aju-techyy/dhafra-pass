-- Dhafra Pass · 0004 keep-alive heartbeat (BUILD_SPEC §13)
-- RLS on, no table policies: the only way in is ping_heartbeat(), which writes
-- at most one row per minute and deletes rows older than 30 days.

create table if not exists public.heartbeat (
  id serial primary key,
  pinged_at timestamptz default now()
);
alter table public.heartbeat enable row level security;

create or replace function public.ping_heartbeat() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from heartbeat where pinged_at > now() - interval '1 minute') then
    insert into heartbeat default values;
  end if;
  delete from heartbeat where pinged_at < now() - interval '30 days';
end; $$;

grant execute on function public.ping_heartbeat() to anon;
