-- Phase 31: an AI-written reflection on a month's Bloom report.
--
-- One per person per month (writing it again replaces it). The server writes
-- it from the month's numbers only (never journal text). Users can read and
-- delete their own; months after the current local month are refused.

create table public.month_reflections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
              references auth.users (id) on delete cascade,
  month       date not null check (extract(day from month) = 1),
  reflection  text not null check (char_length(reflection) between 1 and 1000),
  suggestion  text check (char_length(suggestion) between 1 and 400),
  written_at  timestamptz not null default now(),
  constraint month_reflections_user_month_key unique (user_id, month)
);

comment on table public.month_reflections is
  'AI-written reflection on a month''s Bloom report, one per month.';

-- The unique constraint's index leads with user_id, so it also serves
-- user_id lookups and the foreign key.

create function private.month_reflections_before_write()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.month > pg_catalog.date_trunc('month', public.current_local_date())::date then
    raise exception 'Reflections are for this month or earlier'
      using errcode = '22023';
  end if;
  new.written_at := pg_catalog.now();
  return new;
end;
$$;

revoke execute on function private.month_reflections_before_write()
  from public, anon, authenticated;

create trigger month_reflections_before_write
  before insert or update on public.month_reflections
  for each row execute function private.month_reflections_before_write();

alter table public.month_reflections enable row level security;

create policy "month_reflections: own rows"
  on public.month_reflections for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on table public.month_reflections from anon, authenticated;
grant select, delete on table public.month_reflections to authenticated;
grant insert (month, reflection, suggestion)
  on table public.month_reflections to authenticated;
grant update (month, reflection, suggestion)
  on table public.month_reflections to authenticated;
