-- Dhafra Pass · 0011 heartbeat lockdown (Phase 7, security audit)
-- Run in the Supabase SQL Editor AFTER 0010. Safe to re-run, at any time: the
-- app works the same before and after. No row is changed.
--
-- The heartbeat table was the only one that still had Supabase's default table
-- privileges for the browser roles. Row-level security already refused every
-- row; now they have no access to the table at all, like everywhere else. The
-- keep-alive goes through ping_heartbeat(), which doesn't need it.

begin;

revoke all on table public.heartbeat from public, anon, authenticated;
revoke all on sequence public.heartbeat_id_seq from public, anon, authenticated;

-- The same function with fixed, full names, so nothing can stand in for the table.
create or replace function public.ping_heartbeat() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.heartbeat
    where pinged_at > now() - interval '1 minute'
  ) then
    insert into public.heartbeat default values;
  end if;
  delete from public.heartbeat where pinged_at < now() - interval '30 days';
end;
$$;

revoke execute on function public.ping_heartbeat() from public, authenticated;
grant execute on function public.ping_heartbeat() to anon, service_role;

commit;

select public.ping_heartbeat();

-- Check: one row, every value true.
select
  not has_table_privilege('anon', 'public.heartbeat', 'select, insert, update, delete, truncate') as browser_key_locked_out,
  not has_table_privilege('authenticated', 'public.heartbeat', 'select, insert, update, delete, truncate') as signed_in_locked_out,
  has_function_privilege('anon', 'public.ping_heartbeat()', 'execute') as keep_alive_allowed,
  (select max(pinged_at) > now() - interval '2 minutes' from public.heartbeat) as keep_alive_works,
  (select bool_and(c.relrowsecurity) from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r') as rls_on_every_table;
