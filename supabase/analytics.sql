-- Simple visitor analytics. Run once in the Supabase SQL editor. Safe to run again.
-- Everything lives in its own "analytics" schema, which the public API doesn't expose: the app can
-- add events through one function, and only you (in the Supabase dashboard) can read them.
-- No names, emails or IP addresses: a visitor is a random id kept in their browser.

create schema if not exists analytics;
revoke all on schema analytics from public, anon, authenticated;

create table if not exists analytics.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  visitor uuid not null,
  visit uuid not null,
  name text not null,
  world text,
  -- True when someone is looking at their own world, so your own visits don't count.
  mine boolean not null default false,
  props jsonb not null default '{}'
);
create index if not exists events_visit on analytics.events (visit, id);
create index if not exists events_at on analytics.events (at);

create or replace function public.track(p_visitor uuid, p_visit uuid, p_events jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 50 or length(p_events::text) > 30000 then return; end if;
  -- More than anyone really does in one visit: a broken tab or a prankster.
  if (select count(*) from analytics.events where visit = p_visit) > 500 then return; end if;
  insert into analytics.events (visitor, visit, name, world, mine, props)
    select p_visitor, p_visit, e ->> 'name', left(e ->> 'world', 60), coalesce((e ->> 'mine')::boolean, false), coalesce(e -> 'props', '{}')
    from jsonb_array_elements(p_events) with ordinality as t(e, n)
    where e ->> 'name' ~ '^[a-z_]{2,40}$'
    order by n;
end $$;
revoke all on function public.track(uuid, uuid, jsonb) from public;
grant execute on function public.track(uuid, uuid, jsonb) to anon, authenticated;

-- One row per visit: where they came from and what they did. Visits to your own world are left out.
create or replace view analytics.visits as
with e as (select * from analytics.events where not mine or name in ('signup_start', 'world_created')),
tour_over as (select visit, min(id) as id from e where name in ('tour_complete', 'tour_exit', 'tour_skip') group by visit)
select
  e.visit,
  (array_agg(e.visitor))[1] as visitor,
  min(e.at) as started,
  (array_agg(e.world order by e.id) filter (where e.world is not null))[1] as world,
  coalesce(max(e.props ->> 'utm_source'), max(e.props ->> 'ref'), max(e.props ->> 'referrer'), 'direct') as source,
  max(e.props ->> 'utm_medium') as utm_medium,
  max(e.props ->> 'utm_campaign') as utm_campaign,
  max(e.props ->> 'utm_content') as utm_content,
  max(e.props ->> 'referrer') as referrer,
  max(e.props ->> 'device') as device,
  max((e.props ->> 'seconds')::numeric) filter (where e.name = 'leave') as seconds,
  -- The tour opens by itself after the fly-in, so it only counts once they've gone past the first stop.
  count(*) filter (where e.name = 'tour_step') > 1 as tour_started,
  bool_or(e.name = 'tour_complete') as tour_completed,
  count(*) filter (where e.name = 'tour_step') as tour_steps,
  count(*) filter (where e.name in ('building_open', 'museum_enter', 'museum_piece', 'link_click') and not coalesce((e.props ->> 'touring')::boolean, false)) as clicks,
  count(*) filter (where e.name in ('building_open', 'museum_enter', 'museum_piece', 'link_click') and e.id > o.id) as clicks_after_tour,
  bool_or(e.name = 'museum_enter') as museum,
  bool_or(e.name = 'signup_start') as signup_started,
  bool_or(e.name = 'world_created') as world_created
from e left join tour_over o on o.visit = e.visit
group by e.visit;

-- One row per day.
create or replace view analytics.daily as
select
  (started at time zone 'America/Los_Angeles')::date as day,
  count(distinct visitor) as people,
  count(*) as visits,
  count(*) filter (where tour_started) as started_tour,
  count(*) filter (where tour_completed) as finished_tour,
  count(*) filter (where clicks > 0) as clicked_around,
  count(*) filter (where clicks_after_tour > 0) as clicked_after_tour,
  count(*) filter (where museum) as went_in_museum,
  count(*) filter (where world_created) as made_a_world,
  round(percentile_cont(0.5) within group (order by seconds)::numeric) as typical_seconds
from analytics.visits group by 1 order by 1 desc;

-- One row per place people came from.
create or replace view analytics.sources as
select source, utm_campaign, count(distinct visitor) as people, count(*) as visits,
  count(*) filter (where tour_started) as started_tour,
  count(*) filter (where tour_completed) as finished_tour,
  count(*) filter (where world_created) as made_a_world
from analytics.visits group by 1, 2 order by people desc;

-- What gets opened the most.
create or replace view analytics.popular as
select world, name as action, coalesce(props ->> 'building', props ->> 'to') as what, count(*) as times, count(distinct visitor) as people
from analytics.events where not mine and name in ('building_open', 'museum_piece', 'link_click')
group by 1, 2, 3 order by people desc, times desc;

notify pgrst, 'reload schema';
