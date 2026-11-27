-- Phase 24: more reminder types and celebration notifications.
--
-- New opt-in reminders, each at a chosen local time: habits left today,
-- flashcards due, and a weekly recap on Sundays. All follow pause, quiet
-- hours and the daily limit (priority: morning, evening, habits, review,
-- weekly), and a reminder with nothing to say (no habits left, no words due)
-- isn't sent and doesn't use up the limit.
-- A focus session that runs to its end gets a push (not an in-app entry, and
-- outside the daily limit) so it reaches people with the app in the
-- background. Achieving a goal adds a celebration to the bell.

alter table public.reminder_settings
  add column habits_enabled boolean not null default false,
  add column habits_time time not null default '19:00',
  add column review_enabled boolean not null default false,
  add column review_time time not null default '18:00',
  add column weekly_enabled boolean not null default false,
  add column weekly_time time not null default '18:00',
  add column last_habits_on date,
  add column last_review_on date,
  add column last_weekly_on date;

grant insert (habits_enabled, habits_time, review_enabled, review_time, weekly_enabled, weekly_time)
  on table public.reminder_settings to authenticated;
grant update (habits_enabled, habits_time, review_enabled, review_time, weekly_enabled, weekly_time)
  on table public.reminder_settings to authenticated;

-- Server-written: when the "session complete" push went out.
alter table public.focus_sessions add column notified_at timestamptz;

-- ---------------------------------------------------------------------------
-- Messages. Each returns null when there's nothing worth saying.
-- ---------------------------------------------------------------------------
create or replace function private.habits_left_message(owner uuid, day date)
returns text
language sql
stable
set search_path = ''
as $$
  with left_today as (
    select h.name, h.position, h.created_at
    from public.habits h
    where h.user_id = owner
      and h.archived_at is null
      and (h.days_mask & (1 << (extract(isodow from day)::int - 1))) <> 0
      and not exists (
        select 1 from public.habit_logs l
        where l.habit_id = h.id and l.local_date = day
      )
  )
  select case
    when count(*) = 0 then null
    when count(*) = 1 then '1 habit left today: ' || min(name) || '. You''ve got this.'
    else count(*) || ' habits left today: ' || string_agg(name, ', ' order by position, created_at) || '.'
  end
  from left_today;
$$;

create or replace function private.words_due_message(owner uuid, day date)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when count(*) = 0 then null
    when count(*) = 1 then '1 word is ready to review. A minute is enough.'
    else count(*) || ' words are ready to review. A few minutes is enough.'
  end
  from public.language_words w
  join public.languages l on l.id = w.language_id and l.user_id = w.user_id
  where w.user_id = owner
    and not w.learned
    and l.archived_at is null
    and (w.due_on is null or w.due_on <= day);
$$;

create or replace function private.weekly_recap_message(owner uuid, day date, tz text)
returns text
language sql
stable
set search_path = ''
as $$
  with week as (
    select day - 6 as first_day,
           ((day - 6)::timestamp at time zone tz) as since
  ),
  counts as (
    select
      (select count(*) from public.tasks t, week
        where t.user_id = owner and t.status = 'done' and t.deleted_at is null
          and t.completed_at >= week.since) as tasks,
      (select count(*) from public.habit_logs h, week
        where h.user_id = owner and h.local_date >= week.first_day) as checkins,
      (select count(*) from public.workouts w, week
        where w.user_id = owner and w.local_date >= week.first_day) as workouts,
      (select coalesce(sum(floor(extract(epoch from (
                least(coalesce(f.ended_at, 'infinity'::timestamptz),
                      f.started_at + pg_catalog.make_interval(mins => f.planned_minutes),
                      now()) - f.started_at)) / 60)), 0)
        from public.focus_sessions f, week
        where f.user_id = owner and f.started_at >= week.since) as focus_minutes
  )
  select case
    when tasks + checkins + workouts + focus_minutes = 0 then
      'A new week is a fresh start. What would you like to grow this week?'
    else concat_ws(', ',
      case when tasks > 0 then tasks || ' task' || case when tasks = 1 then '' else 's' end || ' done' end,
      case when checkins > 0 then checkins || ' habit check-in' || case when checkins = 1 then '' else 's' end end,
      case when workouts > 0 then workouts || ' workout' || case when workouts = 1 then '' else 's' end end,
      case when focus_minutes > 0 then
        coalesce(case when focus_minutes >= 60 then floor(focus_minutes / 60)::int || ' h ' end, '')
        || (floor(focus_minutes)::int % 60) || ' min of focus' end
    ) || '. Well done!'
  end
  from counts;
$$;

revoke execute on function private.habits_left_message(uuid, date) from public, anon, authenticated;
revoke execute on function private.words_due_message(uuid, date) from public, anon, authenticated;
revoke execute on function private.weekly_recap_message(uuid, date, text) from public, anon, authenticated;
-- claim_due_reminders() runs as the service role and calls these.
grant usage on schema private to service_role;
grant execute on function private.habits_left_message(uuid, date) to service_role;
grant execute on function private.words_due_message(uuid, date) to service_role;
grant execute on function private.weekly_recap_message(uuid, date, text) to service_role;

-- ---------------------------------------------------------------------------
-- Replaces the Phase 23 version: five timed kinds plus focus completions.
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
    select r.*, p.timezone,
           (pg_catalog.now() at time zone p.timezone)::date as day,
           (pg_catalog.now() at time zone p.timezone)::time as at
    from public.reminder_settings r
    join public.profiles p on p.user_id = r.user_id
    where not r.paused
      and not public.in_quiet_hours(
        (pg_catalog.now() at time zone p.timezone)::time, r.quiet_start, r.quiet_end)
  ),
  -- Timed reminders that are due now (within two hours of their time).
  timed as (
    select l.user_id, l.day, l.timezone, l.daily_limit,
           case when l.sent_on = l.day then l.sent_count else 0 end as sent_today,
           k.kind, k.priority
    from local l
    cross join lateral (values
      ('morning', 1, l.morning_enabled, l.morning_time, l.last_morning_on),
      ('evening', 2, l.evening_enabled, l.evening_time, l.last_evening_on),
      ('habits',  3, l.habits_enabled,  l.habits_time,  l.last_habits_on),
      ('review',  4, l.review_enabled,  l.review_time,  l.last_review_on),
      ('weekly',  5, l.weekly_enabled and extract(isodow from l.day) = 7,
                     l.weekly_time,  l.last_weekly_on)
    ) as k(kind, priority, enabled, at_time, last_on)
    where k.enabled
      and l.at >= k.at_time
      and l.at - k.at_time < interval '2 hours'
      and k.last_on is distinct from l.day
  ),
  -- What each would say; nothing to say means not sent.
  worded as (
    select t.*,
      case t.kind
        when 'morning' then 'Good morning'
        when 'evening' then 'How did today go?'
        when 'habits'  then 'Small steps, big change'
        when 'review'  then 'Time for a quick review'
        else 'Your week in DayBloom'
      end as title,
      case t.kind
        when 'morning' then (
          select case count(*)
                   when 0 then 'A fresh day. What would you like to get done?'
                   when 1 then 'You have 1 task planned today.'
                   else 'You have ' || count(*) || ' tasks planned today.'
                 end
          from public.tasks tk
          where tk.user_id = t.user_id and tk.due_date = t.day
            and tk.status = 'todo' and tk.deleted_at is null)
        when 'evening' then (
          case when exists (
            select 1 from public.days d
            where d.user_id = t.user_id and d.local_date = t.day and d.reviewed_at is not null)
          then null else 'Take a minute to notice how your day went.' end)
        when 'habits' then private.habits_left_message(t.user_id, t.day)
        when 'review' then private.words_due_message(t.user_id, t.day)
        else private.weekly_recap_message(t.user_id, t.day, t.timezone)
      end as body,
      case t.kind
        when 'habits' then '/habits'
        when 'review' then '/languages'
        else '/today'
      end as url
    from timed t
  ),
  -- Within the daily limit, in priority order.
  due as (
    select w.*
    from (
      select w.*, row_number() over (partition by w.user_id order by w.priority) as n
      from worded w
      where w.body is not null
    ) w
    where w.sent_today + w.n <= w.daily_limit
  ),
  claimed as (
    update public.reminder_settings r
       set last_morning_on = case when s.has_morning then s.day else r.last_morning_on end,
           last_evening_on = case when s.has_evening then s.day else r.last_evening_on end,
           last_habits_on  = case when s.has_habits  then s.day else r.last_habits_on end,
           last_review_on  = case when s.has_review  then s.day else r.last_review_on end,
           last_weekly_on  = case when s.has_weekly  then s.day else r.last_weekly_on end,
           sent_count = (case when r.sent_on = s.day then r.sent_count else 0 end) + s.n,
           sent_on = s.day
      from (
        select d.user_id, min(d.day) as day, count(*)::smallint as n,
               bool_or(d.kind = 'morning') as has_morning,
               bool_or(d.kind = 'evening') as has_evening,
               bool_or(d.kind = 'habits')  as has_habits,
               bool_or(d.kind = 'review')  as has_review,
               bool_or(d.kind = 'weekly')  as has_weekly
        from due d
        group by d.user_id
      ) s
     where r.user_id = s.user_id
    returning r.user_id
  ),
  saved as (
    insert into public.notifications (user_id, kind, title, body, url)
    select d.user_id, d.kind, d.title, d.body, d.url from due d
    returning notifications.user_id
  ),
  -- Focus sessions that ran to their planned end in the last 15 minutes.
  focus_done as (
    update public.focus_sessions f
       set notified_at = now()
      from public.profiles p
      left join public.reminder_settings r on r.user_id = p.user_id
     where f.user_id = p.user_id
       and not coalesce(r.paused, false)
       and not public.in_quiet_hours(
         (pg_catalog.now() at time zone p.timezone)::time, r.quiet_start, r.quiet_end)
       -- Only worth marking for someone who can receive a push.
       and exists (select 1 from public.push_subscriptions s where s.user_id = f.user_id)
       and f.notified_at is null
       and f.started_at + pg_catalog.make_interval(mins => f.planned_minutes)
           between now() - interval '15 minutes' and now()
       and coalesce(f.ended_at, 'infinity'::timestamptz)
           >= f.started_at + pg_catalog.make_interval(mins => f.planned_minutes)
    returning f.user_id, f.label
  ),
  pushes as (
    select d.kind, d.user_id, d.title, d.body, d.url from due d
    union all
    select 'focus', fd.user_id, 'Focus session complete',
           coalesce(fd.label || ': ', '') || 'nice work! Take a short break.', '/focus'
    from focus_done fd
  )
  select p.kind, p.user_id, s.endpoint, s.p256dh, s.auth, p.title, p.body, p.url
  from pushes p
  join public.push_subscriptions s on s.user_id = p.user_id
  where s.subscribed_at = (
    select max(other.subscribed_at) from public.push_subscriptions other
    where other.endpoint = s.endpoint
  );
end;
$$;

revoke execute on function public.claim_due_reminders() from public, anon, authenticated;
grant execute on function public.claim_due_reminders() to service_role;

-- ---------------------------------------------------------------------------
-- Celebrations in the bell: achieving a goal.
-- ---------------------------------------------------------------------------
create or replace function private.goal_achieved_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'achieved' and old.status is distinct from 'achieved' then
    insert into public.notifications (user_id, kind, title, body, url)
    values (new.user_id, 'goal', 'Goal achieved: ' || left(new.title, 100),
            'You did it! Take a moment to enjoy this one.', '/goals/' || new.id);
  end if;
  return new;
end;
$$;

revoke execute on function private.goal_achieved_notification() from public, anon, authenticated;

create trigger goals_achieved_notification
  after update on public.goals
  for each row execute function private.goal_achieved_notification();
