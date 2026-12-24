-- ai_requests.local_date is always set by the before-insert trigger from the
-- person's timezone. This default only lets clients omit the column (they
-- may insert just `kind`); the trigger replaces it.
alter table public.ai_requests
  alter column local_date set default current_date;
