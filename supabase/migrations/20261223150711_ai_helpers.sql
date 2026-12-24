-- Phase 28: AI helpers (opt-in) and a per-day request limit.
--
-- profiles.ai_enabled: off by default. Nothing is sent to the AI provider
--   unless the person turns it on in Settings.
-- ai_requests: one row per AI request, written by the server before it
--   calls the provider. Users can read and add their own rows but never
--   change or delete them, so the daily limit can't be reset from a client.
--   The before-insert trigger refuses a request when AI is off or the day's
--   limit is reached. The limit is mirrored as AI_DAILY_LIMIT in
--   src/features/assistant/logic.ts (a DB test compares them).

alter table public.profiles
  add column ai_enabled boolean not null default false;

comment on column public.profiles.ai_enabled is
  'Opt-in for AI helpers. Off by default.';

grant update (ai_enabled) on table public.profiles to authenticated;

create table public.ai_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
              references auth.users (id) on delete cascade,
  kind        text not null
              check (kind in ('quick_add', 'coach', 'plan', 'reflection')),
  local_date  date not null,
  created_at  timestamptz not null default now()
);

comment on table public.ai_requests is
  'One row per AI request, for the daily limit. Insert-only for users.';

create index ai_requests_user_day_idx on public.ai_requests (user_id, local_date);

create function public.ai_daily_limit()
returns integer
language sql
immutable
set search_path = ''
as $$ select 30 $$;

grant execute on function public.ai_daily_limit() to authenticated;

create function private.ai_requests_before_insert()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  tz text;
  enabled boolean;
begin
  select p.timezone, p.ai_enabled into tz, enabled
  from public.profiles p
  where p.user_id = new.user_id;

  if not coalesce(enabled, false) then
    raise exception 'AI helpers are turned off' using errcode = 'P0001',
      hint = 'ai_disabled';
  end if;

  -- The day and the time always come from the database clock.
  new.created_at := pg_catalog.now();
  new.local_date := (pg_catalog.now() at time zone tz)::date;

  if (select count(*) from public.ai_requests r
      where r.user_id = new.user_id and r.local_date = new.local_date)
     >= public.ai_daily_limit() then
    raise exception 'Daily AI limit reached' using errcode = 'P0001',
      hint = 'ai_limit';
  end if;
  return new;
end;
$$;

revoke execute on function private.ai_requests_before_insert()
  from public, anon, authenticated;

create trigger ai_requests_before_insert
  before insert on public.ai_requests
  for each row execute function private.ai_requests_before_insert();

alter table public.ai_requests enable row level security;

create policy "ai_requests: select own"
  on public.ai_requests for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "ai_requests: insert own"
  on public.ai_requests for insert to authenticated
  with check ((select auth.uid()) = user_id);

revoke all on table public.ai_requests from anon, authenticated;
grant select on table public.ai_requests to authenticated;
grant insert (kind) on table public.ai_requests to authenticated;
