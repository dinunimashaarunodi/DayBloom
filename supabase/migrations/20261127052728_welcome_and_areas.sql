-- Phase 27: the welcome flow and a simpler menu.
--
-- onboarded_at: when the person finished or skipped the welcome flow. New
--   accounts start at null and are shown /welcome once. It's stamped with
--   the database clock and never changes once set.
-- hidden_modules: optional areas the person chose not to see in the menu
--   and on Today. Their data stays; showing an area again brings it back.

alter table public.profiles
  add column onboarded_at timestamptz,
  add column hidden_modules text[] not null default '{}'
    constraint profiles_hidden_modules_known check (
      hidden_modules <@ array[
        'habits', 'focus', 'workouts', 'goals',
        'languages', 'journal', 'finance', 'achievements'
      ]::text[]
    );

comment on column public.profiles.onboarded_at is
  'When the welcome flow was finished or skipped; null shows it once.';
comment on column public.profiles.hidden_modules is
  'Optional areas hidden from the menu and Today (see src/lib/modules.ts).';

-- Everyone who already uses DayBloom has, in effect, been welcomed.
update public.profiles set onboarded_at = created_at;

create function private.profiles_stamp_onboarded()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.onboarded_at is not null then
    new.onboarded_at := old.onboarded_at;
  elsif new.onboarded_at is not null then
    new.onboarded_at := pg_catalog.now();
  end if;
  return new;
end;
$$;

revoke execute on function private.profiles_stamp_onboarded()
  from public, anon, authenticated;

create trigger profiles_stamp_onboarded
  before insert or update of onboarded_at on public.profiles
  for each row execute function private.profiles_stamp_onboarded();

grant update (onboarded_at, hidden_modules) on table public.profiles
  to authenticated;
