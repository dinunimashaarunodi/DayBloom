-- Phase 26: the growth garden and the monthly Bloom report.
--
-- Both read only the caller's own data (SECURITY INVOKER, so RLS applies)
-- and work in the caller's local days (profile timezone).
-- An "active day" has any real progress: a task finished, a habit check-in,
-- a workout, a focus session, a journal entry, a reflection or language
-- practice.

create or replace function public.my_active_days(from_day date, to_day date)
returns setof date
language sql
stable
security invoker
set search_path = ''
as $$
  with me as (
    select p.user_id, p.timezone from public.profiles p
    where p.user_id = (select auth.uid())
  )
  select distinct day from (
    select (t.completed_at at time zone me.timezone)::date as day
      from public.tasks t, me
     where t.user_id = me.user_id and t.status = 'done' and t.deleted_at is null
       and t.completed_at >= (from_day::timestamp at time zone me.timezone)
    union all
    select h.local_date from public.habit_logs h, me where h.user_id = me.user_id
    union all
    select w.local_date from public.workouts w, me where w.user_id = me.user_id
    union all
    select (f.started_at at time zone me.timezone)::date
      from public.focus_sessions f, me
     where f.user_id = me.user_id
       and f.started_at >= (from_day::timestamp at time zone me.timezone)
    union all
    select j.local_date from public.journal_entries j, me where j.user_id = me.user_id
    union all
    select d.local_date from public.days d, me
     where d.user_id = me.user_id and d.reviewed_at is not null
    union all
    select l.local_date from public.language_practice l, me where l.user_id = me.user_id
  ) activity
  where day between from_day and to_day
  order by day;
$$;

-- One month's totals, as JSON for the Bloom report. month_start must be the
-- first of a month.
create or replace function public.my_month_report(month_start date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with me as (
    select p.user_id, p.timezone from public.profiles p
    where p.user_id = (select auth.uid())
  ),
  span as (
    select month_start as first_day,
           (month_start + interval '1 month')::date as next_month,
           (month_start::timestamp at time zone me.timezone) as since,
           ((month_start + interval '1 month')::timestamp at time zone me.timezone) as until
    from me
  ),
  top_habit as (
    select h.name, count(*) as n
    from public.habit_logs l
    join public.habits h on h.id = l.habit_id and h.user_id = l.user_id, me, span
    where l.user_id = me.user_id
      and l.local_date >= span.first_day and l.local_date < span.next_month
    group by h.name
    order by n desc, h.name
    limit 1
  )
  select jsonb_build_object(
    'active_days', (
      select count(*) from public.my_active_days(
        (select first_day from span), (select next_month - 1 from span))),
    'tasks_done', (
      select count(*) from public.tasks t, me, span
       where t.user_id = me.user_id and t.status = 'done' and t.deleted_at is null
         and t.completed_at >= span.since and t.completed_at < span.until),
    'habit_checkins', (
      select count(*) from public.habit_logs l, me, span
       where l.user_id = me.user_id
         and l.local_date >= span.first_day and l.local_date < span.next_month),
    'top_habit', (select name from top_habit),
    'top_habit_checkins', coalesce((select n from top_habit), 0),
    'workouts', (
      select count(*) from public.workouts w, me, span
       where w.user_id = me.user_id
         and w.local_date >= span.first_day and w.local_date < span.next_month),
    'workout_minutes', (
      select coalesce(sum(w.duration_minutes), 0) from public.workouts w, me, span
       where w.user_id = me.user_id
         and w.local_date >= span.first_day and w.local_date < span.next_month),
    'focus_minutes', (
      select coalesce(sum(floor(extract(epoch from (
               least(coalesce(f.ended_at, 'infinity'::timestamptz),
                     f.started_at + pg_catalog.make_interval(mins => f.planned_minutes),
                     now()) - f.started_at)) / 60)), 0)::int
        from public.focus_sessions f, me, span
       where f.user_id = me.user_id
         and f.started_at >= span.since and f.started_at < span.until),
    'journal_entries', (
      select count(*) from public.journal_entries j, me, span
       where j.user_id = me.user_id
         and j.local_date >= span.first_day and j.local_date < span.next_month),
    'reflections', (
      select count(*) from public.days d, me, span
       where d.user_id = me.user_id and d.reviewed_at is not null
         and d.local_date >= span.first_day and d.local_date < span.next_month),
    'average_mood', (
      select round(avg(d.mood)::numeric, 1) from public.days d, me, span
       where d.user_id = me.user_id and d.mood is not null
         and d.local_date >= span.first_day and d.local_date < span.next_month),
    'words_learned', (
      select count(*) from public.language_words w, me, span
       where w.user_id = me.user_id and w.learned
         and w.learned_at >= span.since and w.learned_at < span.until),
    'practice_minutes', (
      select coalesce(sum(l.minutes), 0) from public.language_practice l, me, span
       where l.user_id = me.user_id
         and l.local_date >= span.first_day and l.local_date < span.next_month),
    'goals_achieved', (
      select count(*) from public.goals g, me, span
       where g.user_id = me.user_id and g.status = 'achieved'
         and g.achieved_at >= span.since and g.achieved_at < span.until)
  );
$$;

revoke execute on function public.my_active_days(date, date) from public, anon;
grant execute on function public.my_active_days(date, date) to authenticated;
revoke execute on function public.my_month_report(date) from public, anon;
grant execute on function public.my_month_report(date) to authenticated;
