-- Dhafra Pass · 0005 collections and achievements (Phase 2)
-- Run in the Supabase SQL Editor AFTER 0001–0004 and seed.sql.
-- Only adds tables and rows; nothing existing is changed. Safe to re-run.
-- Includes its own reference data, so there is no separate seed step.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name_en text not null check (char_length(name_en) between 1 and 80),
  name_ar text not null check (char_length(name_ar) between 1 and 80),
  description_en text not null default '' check (char_length(description_en) <= 300),
  description_ar text not null default '' check (char_length(description_ar) <= 300),
  kind text not null check (kind in ('category_set', 'towns', 'event', 'curated')),
  rule jsonb not null check (jsonb_typeof(rule) = 'object' and rule ? 'type'),
  event_id uuid references public.events (id) on delete set null,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- Curated collections only: which hosts belong to it.
create table if not exists public.collection_hosts (
  collection_id uuid not null references public.collections (id) on delete cascade,
  host_id uuid not null references public.hosts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (collection_id, host_id)
);

create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name_en text not null check (char_length(name_en) between 1 and 80),
  name_ar text not null check (char_length(name_ar) between 1 and 80),
  description_en text not null default '' check (char_length(description_en) <= 300),
  description_ar text not null default '' check (char_length(description_ar) <= 300),
  icon text not null,
  rule jsonb not null check (jsonb_typeof(rule) = 'object' and rule ? 'type'),
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.visitor_collections (
  visitor_id uuid not null references public.profiles (id) on delete cascade,
  collection_id uuid not null references public.collections (id) on delete cascade,
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (visitor_id, collection_id)
);

create table if not exists public.visitor_achievements (
  visitor_id uuid not null references public.profiles (id) on delete cascade,
  achievement_id uuid not null references public.achievements (id) on delete cascade,
  earned_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (visitor_id, achievement_id)
);

-- ---------------------------------------------------------------------------
-- Security: RLS on every table; browsers can only read.
-- Completions are written by the server after it has checked the stamps.
-- ---------------------------------------------------------------------------
alter table public.collections          enable row level security;
alter table public.collection_hosts     enable row level security;
alter table public.achievements         enable row level security;
alter table public.visitor_collections  enable row level security;
alter table public.visitor_achievements enable row level security;

revoke all on table
  public.collections, public.collection_hosts, public.achievements,
  public.visitor_collections, public.visitor_achievements
from anon, authenticated;

grant select on public.collections, public.collection_hosts, public.achievements
  to anon, authenticated;
grant select on public.visitor_collections, public.visitor_achievements
  to authenticated;
grant all on table
  public.collections, public.collection_hosts, public.achievements,
  public.visitor_collections, public.visitor_achievements
to service_role;

drop policy if exists collections_read on public.collections;
create policy collections_read on public.collections
  for select to anon, authenticated
  using (active or (select public.is_admin()));

drop policy if exists collection_hosts_read on public.collection_hosts;
create policy collection_hosts_read on public.collection_hosts
  for select to anon, authenticated
  using (
    exists (select 1 from public.collections c where c.id = collection_id)
    and exists (select 1 from public.hosts h where h.id = host_id)
  );

drop policy if exists achievements_read on public.achievements;
create policy achievements_read on public.achievements
  for select to anon, authenticated
  using (active or (select public.is_admin()));

drop policy if exists visitor_collections_read_own on public.visitor_collections;
create policy visitor_collections_read_own on public.visitor_collections
  for select to authenticated
  using (visitor_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists visitor_achievements_read_own on public.visitor_achievements;
create policy visitor_achievements_read_own on public.visitor_achievements
  for select to authenticated
  using (visitor_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Collections (BUILD_SPEC §5)
-- ---------------------------------------------------------------------------
insert into public.collections
  (slug, name_en, name_ar, description_en, description_ar, kind, rule, event_id, sort)
select v.slug, v.name_en, v.name_ar, v.description_en, v.description_ar, v.kind,
       v.rule::jsonb, e.id, v.sort
from (values
  ('liwa-festival-2026', 'Liwa Festival edition', 'إصدار مهرجان ليوا',
   'Collect 3 stamps at the Liwa International Festival 2026.',
   'اجمع 3 أختام في مهرجان ليوا الدولي 2026.',
   'event', '{"type":"event_stamps","event":"liwa-festival-2026","min":3}',
   'liwa-festival-2026', 1),
  ('al-dhafra-festival-2026', 'Al Dhafra Festival edition', 'إصدار مهرجان الظفرة',
   'Collect 2 stamps at the Al Dhafra Festival 2026 in Madinat Zayed.',
   'اجمع ختمين في مهرجان الظفرة 2026 في مدينة زايد.',
   'event', '{"type":"event_stamps","event":["al-dhafra-festival-2026-mz","al-dhafra-festival-2026-finale"],"min":2}',
   'al-dhafra-festival-2026-finale', 2),
  ('seven-towns', 'Seven Towns', 'المدن السبع',
   'Meet someone in each of the 7 towns of Al Dhafra.',
   'قابل شخصًا في كل مدينة من مدن الظفرة السبع.',
   'towns', '{"type":"all_towns"}', null, 3),
  ('hands-of-al-dhafra', 'Hands of Al Dhafra', 'أيادي الظفرة',
   'Meet 5 people who make things by hand.',
   'قابل 5 أشخاص يصنعون بأيديهم.',
   'category_set', '{"type":"distinct_hosts","min":5,"category":"crafts"}', null, 4),
  ('palm-and-date', 'Palm & Date', 'النخلة والتمر',
   'Meet 5 people of the palm and the date.',
   'قابل 5 من أهل النخلة والتمر.',
   'category_set', '{"type":"distinct_hosts","min":5,"category":"palm-date"}', null, 5),
  ('al-dhafras-table', 'Al Dhafra''s Table', 'مائدة الظفرة',
   'Meet 5 people who cook and serve.',
   'قابل 5 أشخاص يطبخون ويضيّفون.',
   'category_set', '{"type":"distinct_hosts","min":5,"category":"table"}', null, 6),
  ('the-sands', 'The Sands', 'الرمال',
   'Meet 5 people of the desert.',
   'قابل 5 من أهل الصحراء.',
   'category_set', '{"type":"distinct_hosts","min":5,"category":"sands"}', null, 7),
  ('keepers-of-stories', 'Keepers of Stories', 'حفظة الحكايات',
   'Meet 3 storytellers.',
   'قابل 3 من رواة الحكايات.',
   'category_set', '{"type":"distinct_hosts","min":3,"category":"stories"}', null, 8),
  ('coast-and-islands', 'Coast & Islands', 'الساحل والجزر',
   'Meet 3 people of the sea.',
   'قابل 3 من أهل البحر.',
   'category_set', '{"type":"distinct_hosts","min":3,"category":"coast"}', null, 9)
) as v(slug, name_en, name_ar, description_en, description_ar, kind, rule, event, sort)
left join public.events e on e.slug = v.event
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Achievements (BUILD_SPEC §5). The two that need purchases (Phase 3) and
-- story listens (Phase 5) start inactive, so nobody sees one they can't earn.
-- ---------------------------------------------------------------------------
insert into public.achievements
  (slug, name_en, name_ar, description_en, description_ar, icon, rule, active, sort)
select v.slug, v.name_en, v.name_ar, v.description_en, v.description_ar, v.icon,
       v.rule::jsonb, v.active, v.sort
from (values
  ('first-stamp', 'First stamp', 'الختم الأول',
   'Collect your first stamp.', 'اجمع ختمك الأول.',
   'stamp', '{"type":"distinct_hosts","min":1}', true, 1),
  ('three-makers', 'Met 3 makers', 'قابلت 3 حرفيين',
   'Meet 3 people who make things by hand.', 'قابل 3 أشخاص يصنعون بأيديهم.',
   'hand', '{"type":"distinct_hosts","min":3,"category":"crafts"}', true, 2),
  ('three-towns', 'Visited 3 towns', 'زرت 3 مدن',
   'Collect stamps in 3 different towns.', 'اجمع أختامًا من 3 مدن مختلفة.',
   'map', '{"type":"distinct_towns","min":3}', true, 3),
  ('explorer', 'Explorer', 'المستكشف',
   'Meet people from 4 different categories.', 'قابل أشخاصًا من 4 فئات مختلفة.',
   'compass', '{"type":"category_count","min":4}', true, 4),
  ('three-young-hosts', 'Supported 3 young hosts', 'دعمت 3 مضيفين شباب',
   'Meet 3 young hosts.', 'قابل 3 مضيفين شباب.',
   'sprout', '{"type":"young_hosts","min":3}', true, 5),
  ('second-event', 'Came back for a second event', 'عدت لفعالية ثانية',
   'Collect stamps at 2 different events.', 'اجمع أختامًا من فعاليتين مختلفتين.',
   'calendar', '{"type":"events_attended","min":2}', true, 6),
  ('five-stories', 'Heard 5 stories', 'سمعت 5 حكايات',
   'Listen to 5 stories.', 'استمع إلى 5 حكايات.',
   'headphones', '{"type":"stories_heard","min":5}', false, 7),
  ('first-purchase', 'First confirmed purchase', 'أول عملية شراء مؤكدة',
   'Buy something from a host who confirms it.', 'اشترِ من مضيف يؤكد عملية الشراء.',
   'bag', '{"type":"confirmed_purchases","min":1}', false, 8)
) as v(slug, name_en, name_ar, description_en, description_ar, icon, rule, active, sort)
on conflict (slug) do nothing;
