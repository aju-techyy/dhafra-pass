-- Dhafra Pass · 0010 impact board (Phase 6)
-- Run in the Supabase SQL Editor AFTER 0009, and BEFORE deploying the Phase 6
-- code. Adds one read-only function; no table or row is changed. Safe to re-run.

-- ---------------------------------------------------------------------------
-- Everything the public board shows, as totals.
--
-- Meetings with sample hosts and with real hosts are never added together:
--   p_sample = true   only sample hosts (the board then says "Sample data")
--   p_sample = false  only real hosts
--   p_sample = null   real hosts once someone has met one, sample hosts until then
--
-- security definer: anyone may call it, although nobody can read stamps. So it
-- must never return a visitor's id, name or anything else about one person. The
-- list of recent meetings names the host and the town, not the visitor.
-- ---------------------------------------------------------------------------
create or replace function public.impact_board(p_sample boolean default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  has_real boolean;
  want_sample boolean;
  result jsonb;
begin
  select exists (
    select 1 from public.stamps s
    join public.hosts h on h.id = s.host_id
    where not h.is_sample
  ) into has_real;
  want_sample := coalesce(p_sample, not has_real);

  with met as (
    select s.visitor_id, s.host_id, s.event_id, s.stamp_day, s.claimed_at,
           s.verification, h.town_id, h.is_young, h.status, h.slug,
           h.name_en, h.name_ar
    from public.stamps s
    join public.hosts h on h.id = s.host_id
    where h.is_sample = want_sample
  ),
  -- Came back: the same host on two days, or a second event.
  came_back as (
    select visitor_id from met
    group by visitor_id, host_id having count(distinct stamp_day) >= 2
    union
    select visitor_id from met
    group by visitor_id having count(distinct event_id) >= 2
  ),
  by_town as (
    select t.slug, t.name_en, t.name_ar, t.sort,
           count(distinct m.host_id) as people, count(m.host_id) as stamps
    from public.towns t
    left join met m on m.town_id = t.id
    group by t.id
  ),
  -- A host with two categories counts in both.
  by_category as (
    select c.slug, c.name_en, c.name_ar, c.sort,
           count(distinct m.host_id) as people, count(m.host_id) as stamps
    from public.categories c
    left join public.host_categories hc on hc.category_id = c.id
    left join met m on m.host_id = hc.host_id
    group by c.id
  ),
  by_event as (
    select e.slug, e.name_en, e.name_ar, e.starts_at,
           count(distinct m.host_id) as people, count(m.host_id) as stamps
    from public.events e
    left join met m on m.event_id = e.id
    where e.starts_at <= now()
    group by e.id
    order by e.starts_at desc
    limit 8
  ),
  recent as (
    select m.slug, m.name_en, m.name_ar, t.name_en as town_en,
           t.name_ar as town_ar, m.claimed_at
    from met m
    join public.towns t on t.id = m.town_id
    where m.status = 'approved'
    order by m.claimed_at desc
    limit 8
  )
  select jsonb_build_object(
    'sample', want_sample,
    'has_real', has_real,
    'totals', jsonb_build_object(
      'stamps', (select count(*) from met),
      'synced_later', (select count(*) from met where verification = 'offline'),
      'people', (select count(distinct host_id) from met),
      'visitors', (select count(distinct visitor_id) from met),
      'returning_visitors', (select count(*) from came_back),
      'young_hosts', (select count(distinct host_id) from met where is_young),
      'stories_heard', (
        select count(*) from public.story_listens l
        join public.stories st on st.id = l.story_id
        join public.hosts h on h.id = st.host_id
        where h.is_sample = want_sample
      )
    ),
    'towns', (select coalesce(jsonb_agg(jsonb_build_object(
        'slug', slug, 'name_en', name_en, 'name_ar', name_ar,
        'people', people, 'stamps', stamps) order by sort), '[]') from by_town),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object(
        'slug', slug, 'name_en', name_en, 'name_ar', name_ar,
        'people', people, 'stamps', stamps) order by sort), '[]') from by_category),
    'events', (select coalesce(jsonb_agg(jsonb_build_object(
        'slug', slug, 'name_en', name_en, 'name_ar', name_ar,
        'people', people, 'stamps', stamps) order by starts_at desc), '[]') from by_event),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object(
        'host', slug, 'name_en', name_en, 'name_ar', name_ar,
        'town_en', town_en, 'town_ar', town_ar,
        'at', claimed_at) order by claimed_at desc), '[]') from recent)
  ) into result;
  return result;
end;
$$;

revoke execute on function public.impact_board(boolean) from public;
grant execute on function public.impact_board(boolean) to anon, authenticated, service_role;

-- Make the new function visible to the API straight away.
notify pgrst, 'reload schema';

-- Check: one row, every value true.
select
  has_function_privilege('anon', 'public.impact_board(boolean)', 'execute') as anyone_can_open_it,
  jsonb_array_length(public.impact_board() -> 'towns') = 7 as seven_towns,
  (public.impact_board(true) ->> 'sample')::boolean as sample_view,
  not (public.impact_board(false) ->> 'sample')::boolean as real_view,
  not has_table_privilege('anon', 'public.stamps', 'select') as stamps_still_private;
