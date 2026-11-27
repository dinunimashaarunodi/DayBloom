-- Phase 23: notification controls and the in-app notification center.
--
-- reminder_settings gains: pause everything, quiet hours (may wrap past
-- midnight) and a daily limit. notifications is the in-app list behind the
-- bell: every reminder is written there, so people without push (or on an
-- iPhone that hasn't added the app to its home screen) still see them.
-- Only the server writes notifications; users can read, mark read and delete.

alter table public.reminder_settings
  add column paused boolean not null default false,
  add column quiet_start time,
  add column quiet_end time,
  add column daily_limit smallint not null default 3 check (daily_limit between 1 and 10),
  -- Written only by claim_due_reminders(): how many were sent on sent_on.
  add column sent_on date,
  add column sent_count smallint not null default 0,
  add constraint reminder_settings_quiet_hours check ((quiet_start is null) = (quiet_end is null));

grant insert (paused, quiet_start, quiet_end, daily_limit)
  on table public.reminder_settings to authenticated;
grant update (paused, quiet_start, quiet_end, daily_limit)
  on table public.reminder_settings to authenticated;

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
              references auth.users (id) on delete cascade,
  kind        text not null check (char_length(kind) between 1 and 40),
  title       text not null check (char_length(title) between 1 and 120),
  body        text not null check (char_length(body) <= 300),
  url         text not null default '/today' check (url ~ '^/[^/]'),
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);

create index notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

create policy "notifications: select own"
  on public.notifications for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "notifications: update own"
  on public.notifications for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "notifications: delete own"
  on public.notifications for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.notifications from anon, authenticated;
grant select, delete on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;

-- ---------------------------------------------------------------------------
-- Is `at` inside the quiet hours start..end? A range like 22:00–07:00 wraps
-- past midnight. Mirrors inQuietHours() in src/features/reminders/logic.ts.
-- ---------------------------------------------------------------------------
create or replace function public.in_quiet_hours(at time, quiet_start time, quiet_end time)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when quiet_start is null or quiet_end is null or quiet_start = quiet_end then false
    when quiet_start < quiet_end then at >= quiet_start and at < quiet_end
    else at >= quiet_start or at < quiet_end
  end;
$$;

revoke execute on function public.in_quiet_hours(time, time, time) from public, anon;
grant execute on function public.in_quiet_hours(time, time, time) to authenticated;

-- ---------------------------------------------------------------------------
-- Replaces the Phase 20 version. Due reminders now respect pause, quiet hours
-- and the daily limit, are claimed even without a push device, and are always
-- written to the in-app notification list. Push rows are returned only for
-- subscribed devices.
-- ---------------------------------------------------------------------------
create or replace function public.claim_due_reminders()
returns table (
  kind text,
  user_id uuid,
  endpoint text,
  p256dh text,
  auth text,
  title text,
  body text,
  url text
)
language plpgsql
security invoker
set search_path = ''
as $$
begin
  return query
  with local as (
    select r.user_id,
           (pg_catalog.now() at time zone p.timezone)::date as day,
           (pg_catalog.now() at time zone p.timezone)::time as at,
           r.morning_enabled, r.morning_time, r.last_morning_on,
           r.evening_enabled, r.evening_time, r.last_evening_on,
           r.daily_limit,
           case when r.sent_on = (pg_catalog.now() at time zone p.timezone)::date
                then r.sent_count else 0 end as sent_today
    from public.reminder_settings r
    join public.profiles p on p.user_id = r.user_id
    where (r.morning_enabled or r.evening_enabled)
      and not r.paused
      and not public.in_quiet_hours(
        (pg_catalog.now() at time zone p.timezone)::time, r.quiet_start, r.quiet_end)
  ),
  candidates as (
    select l.user_id, 'morning'::text as kind, l.day, l.daily_limit, l.sent_today
    from local l
    where l.morning_enabled
      and l.at >= l.morning_time
      and l.at - l.morning_time < interval '2 hours'
      and l.last_morning_on is distinct from l.day
    union all
    select l.user_id, 'evening', l.day, l.daily_limit, l.sent_today
    from local l
    where l.evening_enabled
      and l.at >= l.evening_time
      and l.at - l.evening_time < interval '2 hours'
      and l.last_evening_on is distinct from l.day
  ),
  -- Within the daily limit (counting what was already sent today).
  due as (
    select c.user_id, c.kind, c.day
    from (
      select c.*, row_number() over (partition by c.user_id order by c.kind desc) as n
      from candidates c
    ) c
    where c.sent_today + c.n <= c.daily_limit
  ),
  claimed as (
    update public.reminder_settings r
       set last_morning_on = case when exists (select 1 from due d where d.user_id = r.user_id and d.kind = 'morning') then d0.day else r.last_morning_on end,
           last_evening_on = case when exists (select 1 from due d where d.user_id = r.user_id and d.kind = 'evening') then d0.day else r.last_evening_on end,
           sent_count = (case when r.sent_on = d0.day then r.sent_count else 0 end)
                        + (select count(*) from due d where d.user_id = r.user_id)::smallint,
           sent_on = d0.day
      from (select distinct d.user_id, d.day from due d) d0
     where r.user_id = d0.user_id
    returning r.user_id, d0.day
  ),
  messages as (
    select d.user_id, d.kind,
      case d.kind when 'morning' then 'Good morning' else 'How did today go?' end as title,
      case d.kind
        when 'morning' then (
          select case count(*)
                   when 0 then 'A fresh day. What would you like to get done?'
                   when 1 then 'You have 1 task planned today.'
                   else 'You have ' || count(*) || ' tasks planned today.'
                 end
          from public.tasks t
          where t.user_id = d.user_id and t.due_date = d.day
            and t.status = 'todo' and t.deleted_at is null
        )
        else 'Take a minute to notice how your day went.'
      end as body
    from due d
    join claimed c on c.user_id = d.user_id
    -- The evening reminder is only for days that aren't reflected on yet.
    where d.kind = 'morning' or not exists (
      select 1 from public.days dd
      where dd.user_id = d.user_id and dd.local_date = d.day and dd.reviewed_at is not null
    )
  ),
  -- Always runs (Postgres executes data-changing steps even when unused).
  saved as (
    insert into public.notifications (user_id, kind, title, body, url)
    select m.user_id, m.kind, m.title, m.body, '/today' from messages m
    returning notifications.user_id
  )
  select m.kind, m.user_id, s.endpoint, s.p256dh, s.auth, m.title, m.body, '/today'::text
  from messages m
  join public.push_subscriptions s on s.user_id = m.user_id
  where s.subscribed_at = (
    select max(other.subscribed_at) from public.push_subscriptions other
    where other.endpoint = s.endpoint
  );
end;
$$;

revoke execute on function public.claim_due_reminders() from public, anon, authenticated;
grant execute on function public.claim_due_reminders() to service_role;
