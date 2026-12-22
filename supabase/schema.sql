-- STRIDE cloud sync schema (Supabase / Postgres).
-- Run this once in the Supabase SQL Editor (Dashboard → SQL → New query).
--
-- Model: each row stores the app record as a JSONB `data` blob plus an
-- `updated_at` epoch-ms bigint used for last-write-wins sync. Row Level
-- Security scopes every row to its owner (auth.uid()). Deletions propagate via
-- a tombstone table so removals reach other devices.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at bigint not null
);

create table if not exists public.workouts (
  id         text not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at bigint not null,
  primary key (user_id, id)
);

create table if not exists public.programs (
  id         text not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at bigint not null,
  primary key (user_id, id)
);

create table if not exists public.custom_exercises (
  id         text not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at bigint not null,
  primary key (user_id, id)
);

-- Nutrition journal (Fuel): one row per logged food.
create table if not exists public.food_logs (
  id         text not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at bigint not null,
  primary key (user_id, id)
);

-- Reusable foods ("My Foods" + catalogue cache).
create table if not exists public.foods (
  id         text not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at bigint not null,
  primary key (user_id, id)
);

-- Workout planner blueprints.
create table if not exists public.plans (
  id         text not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at bigint not null,
  primary key (user_id, id)
);

-- Hydration tracker: one row per water intake event.
create table if not exists public.water_logs (
  id         text not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at bigint not null,
  primary key (user_id, id)
);

-- Tombstones for deleted records (so deletions sync across devices).
create table if not exists public.deletions (
  user_id    uuid not null references auth.users (id) on delete cascade,
  entity     text not null check (entity in ('workouts', 'programs', 'custom_exercises', 'food_logs', 'foods', 'plans', 'water_logs')),
  entity_id  text not null,
  deleted_at bigint not null,
  primary key (user_id, entity, entity_id)
);

-- Migration for installs created before the Fuel update: widen the tombstone
-- entity check to cover the nutrition entities. (No-op on fresh installs.)
alter table public.deletions drop constraint if exists deletions_entity_check;
alter table public.deletions add constraint deletions_entity_check
  check (entity in ('workouts', 'programs', 'custom_exercises', 'food_logs', 'foods', 'plans', 'water_logs'));

create index if not exists workouts_updated_idx on public.workouts (user_id, updated_at);
create index if not exists programs_updated_idx on public.programs (user_id, updated_at);
create index if not exists custom_exercises_updated_idx on public.custom_exercises (user_id, updated_at);
create index if not exists food_logs_updated_idx on public.food_logs (user_id, updated_at);
create index if not exists foods_updated_idx on public.foods (user_id, updated_at);
create index if not exists plans_updated_idx on public.plans (user_id, updated_at);
create index if not exists water_logs_updated_idx on public.water_logs (user_id, updated_at);
create index if not exists deletions_updated_idx on public.deletions (user_id, deleted_at);

-- ---------------------------------------------------------------------------
-- Row Level Security — each user can only see and write their own rows.
-- ---------------------------------------------------------------------------

alter table public.profiles         enable row level security;
alter table public.workouts         enable row level security;
alter table public.programs         enable row level security;
alter table public.custom_exercises enable row level security;
alter table public.food_logs        enable row level security;
alter table public.foods            enable row level security;
alter table public.plans            enable row level security;
alter table public.water_logs       enable row level security;
alter table public.deletions        enable row level security;

do $$
declare t text;
begin
  foreach t in array array['profiles','workouts','programs','custom_exercises','food_logs','foods','plans','water_logs','deletions']
  loop
    execute format('drop policy if exists %I_owner on public.%I;', t, t);
    execute format(
      'create policy %I_owner on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());',
      t, t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Realtime — broadcast row changes so other devices update live.
-- ---------------------------------------------------------------------------

do $$
begin
  begin execute 'alter publication supabase_realtime add table public.workouts';         exception when duplicate_object then null; end;
  begin execute 'alter publication supabase_realtime add table public.programs';         exception when duplicate_object then null; end;
  begin execute 'alter publication supabase_realtime add table public.custom_exercises'; exception when duplicate_object then null; end;
  begin execute 'alter publication supabase_realtime add table public.food_logs';        exception when duplicate_object then null; end;
  begin execute 'alter publication supabase_realtime add table public.foods';            exception when duplicate_object then null; end;
  begin execute 'alter publication supabase_realtime add table public.plans';            exception when duplicate_object then null; end;
  begin execute 'alter publication supabase_realtime add table public.water_logs';       exception when duplicate_object then null; end;
  begin execute 'alter publication supabase_realtime add table public.profiles';         exception when duplicate_object then null; end;
  begin execute 'alter publication supabase_realtime add table public.deletions';        exception when duplicate_object then null; end;
end $$;

-- ---------------------------------------------------------------------------
-- AI Agent Read-Only Access — personal access tokens + read-only RPC
-- ---------------------------------------------------------------------------
-- Tokens are generated client-side (`stride_<random>`) and stored only as
-- lowercase hex SHA-256 hashes. Authenticated users manage their own tokens
-- via RLS; AI agents read data exclusively through `agent_read_data(...)`
-- (either directly over PostgREST or via the `agent-api` Edge Function for
-- Remote MCP + Bearer REST).

create table if not exists public.agent_tokens (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  name         text not null,
  token_prefix text not null,
  token_hash   text not null unique,
  created_at   bigint not null,
  last_used_at bigint,
  revoked_at   bigint
);

create index if not exists agent_tokens_user_idx
  on public.agent_tokens (user_id, created_at desc);

alter table public.agent_tokens enable row level security;

drop policy if exists agent_tokens_owner on public.agent_tokens;
create policy agent_tokens_owner on public.agent_tokens
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Internal helper: validates a raw bearer token against its SHA-256 hash,
-- stamps `last_used_at`, and returns the owning `user_id`. Not directly
-- callable by clients.
create or replace function public._resolve_agent_token(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_hash   text;
  v_row    record;
  v_now_ms bigint;
begin
  if p_token is null or length(trim(p_token)) < 16 then
    raise exception 'Invalid or revoked agent token' using errcode = '28000';
  end if;

  v_hash := encode(sha256(convert_to(trim(p_token), 'UTF8')), 'hex');

  select id, user_id
    into v_row
    from public.agent_tokens
   where token_hash = v_hash
     and revoked_at is null
   limit 1;

  if not found then
    raise exception 'Invalid or revoked agent token' using errcode = '28000';
  end if;

  v_now_ms := (extract(epoch from now()) * 1000)::bigint;
  update public.agent_tokens
     set last_used_at = v_now_ms
   where id = v_row.id;

  return v_row.user_id;
end;
$$;

revoke all on function public._resolve_agent_token(text) from public, anon, authenticated;

-- Read-only RPC returning the token owner's synced STRIDE data.
-- Callable directly via PostgREST (`POST /rest/v1/rpc/agent_read_data`) or
-- through the `agent-api` Supabase Edge Function (Remote MCP + REST).
create or replace function public.agent_read_data(
  p_token     text,
  p_sections  text[]  default null,
  p_since     bigint  default null,
  p_date_from text    default null,
  p_date_to   text    default null,
  p_limit     integer default 200
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_user_id uuid;
  v_all     boolean;
  v_lim     integer;
  v_result  jsonb := jsonb_build_object(
    'schemaVersion', 1,
    'readOnly', true,
    'generatedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  );
  v_val     jsonb;
begin
  v_user_id := public._resolve_agent_token(p_token);
  v_all := p_sections is null or array_length(p_sections, 1) is null;
  v_lim := greatest(1, least(coalesce(p_limit, 200), 1000));

  if v_all or 'profile' = any(p_sections) then
    select data into v_val
      from public.profiles
     where user_id = v_user_id;
    v_result := v_result || jsonb_build_object('profile', coalesce(v_val, 'null'::jsonb));
  end if;

  if v_all or 'workouts' = any(p_sections) then
    select coalesce(jsonb_agg(sub.data order by sub.sort_ts desc), '[]'::jsonb)
      into v_val
      from (
        select data, coalesce((data->>'startedAt')::bigint, updated_at) as sort_ts
          from public.workouts
         where user_id = v_user_id
           and (p_since is null or coalesce((data->>'startedAt')::bigint, updated_at) >= p_since)
           and (
             p_date_from is null
             or to_char(
                  to_timestamp(coalesce((data->>'startedAt')::bigint, updated_at) / 1000.0) at time zone 'UTC',
                  'YYYY-MM-DD'
                ) >= p_date_from
           )
           and (
             p_date_to is null
             or to_char(
                  to_timestamp(coalesce((data->>'startedAt')::bigint, updated_at) / 1000.0) at time zone 'UTC',
                  'YYYY-MM-DD'
                ) <= p_date_to
           )
         order by sort_ts desc
         limit v_lim
      ) sub;
    v_result := v_result || jsonb_build_object('workouts', v_val);
  end if;

  if v_all or 'programs' = any(p_sections) then
    select coalesce(jsonb_agg(data order by updated_at desc), '[]'::jsonb)
      into v_val
      from public.programs
     where user_id = v_user_id;
    v_result := v_result || jsonb_build_object('programs', v_val);
  end if;

  if v_all or 'custom_exercises' = any(p_sections) then
    select coalesce(jsonb_agg(data order by updated_at desc), '[]'::jsonb)
      into v_val
      from public.custom_exercises
     where user_id = v_user_id;
    v_result := v_result || jsonb_build_object('custom_exercises', v_val);
  end if;

  if v_all or 'plans' = any(p_sections) then
    select coalesce(jsonb_agg(data order by updated_at desc), '[]'::jsonb)
      into v_val
      from public.plans
     where user_id = v_user_id;
    v_result := v_result || jsonb_build_object('plans', v_val);
  end if;

  if v_all or 'food_logs' = any(p_sections) then
    select coalesce(jsonb_agg(sub.data order by sub.log_date desc, sub.logged_at desc), '[]'::jsonb)
      into v_val
      from (
        select data,
               coalesce(data->>'date', '') as log_date,
               coalesce((data->>'loggedAt')::bigint, updated_at) as logged_at
          from public.food_logs
         where user_id = v_user_id
           and (p_since is null or coalesce((data->>'loggedAt')::bigint, updated_at) >= p_since)
           and (p_date_from is null or coalesce(data->>'date', '') >= p_date_from)
           and (p_date_to is null or coalesce(data->>'date', '') <= p_date_to)
         order by log_date desc, logged_at desc
         limit v_lim
      ) sub;
    v_result := v_result || jsonb_build_object('food_logs', v_val);
  end if;

  if v_all or 'foods' = any(p_sections) then
    select coalesce(jsonb_agg(data order by updated_at desc), '[]'::jsonb)
      into v_val
      from public.foods
     where user_id = v_user_id;
    v_result := v_result || jsonb_build_object('foods', v_val);
  end if;

  if v_all or 'water_logs' = any(p_sections) then
    select coalesce(jsonb_agg(sub.data order by sub.log_date desc, sub.logged_at desc), '[]'::jsonb)
      into v_val
      from (
        select data,
               coalesce(data->>'date', '') as log_date,
               coalesce((data->>'loggedAt')::bigint, updated_at) as logged_at
          from public.water_logs
         where user_id = v_user_id
           and (p_since is null or coalesce((data->>'loggedAt')::bigint, updated_at) >= p_since)
           and (p_date_from is null or coalesce(data->>'date', '') >= p_date_from)
           and (p_date_to is null or coalesce(data->>'date', '') <= p_date_to)
         order by log_date desc, logged_at desc
         limit v_lim
      ) sub;
    v_result := v_result || jsonb_build_object('water_logs', v_val);
  end if;

  return v_result;
end;
$$;

revoke all on function public.agent_read_data(text, text[], bigint, text, text, integer) from public;
grant execute on function public.agent_read_data(text, text[], bigint, text, text, integer) to anon, authenticated;

-- Non-destructive write RPC allowing AI agents to create or update records in
-- approved training & nutrition tables (food_logs, foods, water_logs, workouts,
-- plans). Deletes, profile edits, and token changes are intentionally disallowed.
create or replace function public.agent_write_record(
  p_token  text,
  p_entity text,
  p_record jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_user_id uuid;
  v_id      text;
  v_now_ms  bigint;
  v_data    jsonb;
begin
  v_user_id := public._resolve_agent_token(p_token);

  if p_entity not in ('food_logs', 'foods', 'water_logs', 'workouts', 'plans') then
    raise exception 'Entity "%" is not writable by AI agents', coalesce(p_entity, '')
      using errcode = '22023';
  end if;

  if p_record is null or jsonb_typeof(p_record) <> 'object' then
    raise exception 'p_record must be a JSON object' using errcode = '22023';
  end if;

  v_id := trim(coalesce(p_record->>'id', ''));
  if length(v_id) < 1 or length(v_id) > 128 then
    raise exception 'p_record.id must be a non-empty string (max 128 chars)' using errcode = '22023';
  end if;

  v_now_ms := (extract(epoch from now()) * 1000)::bigint;
  v_data := p_record || jsonb_build_object('id', v_id, 'updatedAt', v_now_ms);

  execute format(
    'insert into public.%I (id, user_id, data, updated_at)
     values ($1, $2, $3, $4)
     on conflict (user_id, id) do update
       set data = excluded.data,
           updated_at = excluded.updated_at',
    p_entity
  ) using v_id, v_user_id, v_data, v_now_ms;

  return jsonb_build_object(
    'ok', true,
    'entity', p_entity,
    'id', v_id,
    'updatedAt', v_now_ms,
    'record', v_data
  );
end;
$$;

revoke all on function public.agent_write_record(text, text, jsonb) from public;
grant execute on function public.agent_write_record(text, text, jsonb) to anon, authenticated;


