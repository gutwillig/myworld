-- "I was part of this": people who list themselves on someone's building.
-- Run once in the Supabase SQL editor. Safe to run again.
-- Nobody can write to the table directly. Names show right away, the world's owner can take
-- any of them off, and email addresses are only ever shown to that owner.

create table if not exists public.building_people (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds(id) on delete cascade,
  -- No foreign key: knocking a building down and undoing it shouldn't lose its people.
  building_id uuid not null,
  name text not null check (char_length(name) between 1 and 60),
  relation text not null check (relation in ('worked', 'project')),
  email text not null check (char_length(email) <= 200),
  -- The person's own world, when they were signed in.
  from_world uuid references public.worlds(id) on delete set null,
  -- 'pending' only means the owner hasn't looked at it yet. It's public either way.
  status text not null default 'pending' check (status in ('pending', 'approved')),
  created_at timestamptz not null default now(),
  unique (building_id, email)
);
create index if not exists building_people_world on public.building_people (world_id, status);

alter table public.building_people enable row level security;
revoke all on public.building_people from anon, authenticated;
-- Every column except email.
grant select (id, world_id, building_id, name, relation, from_world, status, created_at)
  on public.building_people to anon, authenticated;
grant update (status) on public.building_people to authenticated;
grant delete on public.building_people to authenticated;

drop policy if exists "Approved people are public" on public.building_people;
drop policy if exists "People are public" on public.building_people;
create policy "People are public" on public.building_people for select
  using (exists (select 1 from public.worlds w where w.id = world_id and w.is_public));

drop policy if exists "Owners see their people" on public.building_people;
create policy "Owners see their people" on public.building_people for select to authenticated
  using (exists (select 1 from public.worlds w where w.id = world_id and w.owner_id = auth.uid()));

drop policy if exists "Owners approve people" on public.building_people;
create policy "Owners approve people" on public.building_people for update to authenticated
  using (exists (select 1 from public.worlds w where w.id = world_id and w.owner_id = auth.uid()))
  with check (exists (select 1 from public.worlds w where w.id = world_id and w.owner_id = auth.uid()));

drop policy if exists "Owners remove people" on public.building_people;
create policy "Owners remove people" on public.building_people for delete to authenticated
  using (exists (select 1 from public.worlds w where w.id = world_id and w.owner_id = auth.uid()));

-- The only way in: always lands as not yet seen by the owner.
create or replace function public.ask_to_join_building(p_building uuid, p_name text, p_relation text, p_email text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_world uuid;
  v_owner uuid;
  v_mine uuid;
  v_email text := lower(trim(coalesce(auth.jwt() ->> 'email', p_email)));
begin
  select w.id, w.owner_id into v_world, v_owner
    from public.buildings b join public.worlds w on w.id = b.world_id
    where b.id = p_building and w.is_public;
  if v_world is null then raise exception 'No such building'; end if;
  if v_owner = auth.uid() then raise exception 'This one is already yours'; end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That email doesn''t look right'; end if;
  -- Keeps a prankster from burying the owner.
  if (select count(*) from public.building_people p where p.world_id = v_world and p.status = 'pending') >= 100 then
    raise exception 'Too many people are waiting for a look';
  end if;
  if auth.uid() is not null then
    select w.id into v_mine from public.worlds w where w.owner_id = auth.uid() order by w.updated_at desc limit 1;
  end if;
  insert into public.building_people (world_id, building_id, name, relation, email, from_world)
    values (v_world, p_building, trim(p_name), p_relation, v_email, v_mine)
    -- Asking again once you've built a world links it. Only a signed-in person can do that for their own email.
    on conflict (building_id, email) do update
      set from_world = coalesce(excluded.from_world, public.building_people.from_world);
end $$;
revoke all on function public.ask_to_join_building(uuid, text, text, text) from public;
grant execute on function public.ask_to_join_building(uuid, text, text, text) to anon, authenticated;

-- Who the signed-in owner hasn't looked at yet, with emails so they can tell who it is.
create or replace function public.my_building_requests()
returns table (id uuid, world_id uuid, building_id uuid, name text, relation text, email text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.world_id, p.building_id, p.name, p.relation, p.email
    from public.building_people p join public.worlds w on w.id = p.world_id
    where w.owner_id = auth.uid() and p.status = 'pending'
    order by p.created_at limit 20;
$$;
revoke all on function public.my_building_requests() from public, anon;
grant execute on function public.my_building_requests() to authenticated;

notify pgrst, 'reload schema';
