# DayBloom

A multi-user personal productivity and life-progress web app, installable as a PWA.
Anyone can sign up, and each user sees only their own data.

## Current phase

**Phase 6 is in progress.**

- Done: account deletion, privacy page, security headers, deleted-account sign-out, and deployment prep (`vercel.json`, `docs/deployment.md`).
- Production Supabase `daybloom-prod` (ref `qgzofjctcvtkpxwvzspc`, Mumbai) is created and has all migrations.
- **Live:** https://day-bloom-lilac.vercel.app (Vercel, deploys from GitHub `main`; uses `daybloom-prod`).
  - Prod auth: Site URL is the live domain. Redirects allow it, the preview pattern `https://day-bloom-*-nimasha-arunodis-projects.vercel.app/**`, and the URLs the Vercel integration added.
  - Prod auth was pushed from a temporary copy of `config.toml` (`config push --project-ref <prod> --workdir <tmp>`), auth service only.
- Still waiting on: Resend SMTP (needs a verified domain).

**Phases 23–27 (motivation: notifications, celebrations, suggestions, garden, onboarding) are verified on dev.** Prod has every migration (up to `20261127052728`, applied 2026-11-27 via `db query --linked --file`, as direct connections timed out). Prod reminders are set up (Edge Function, its secrets, Vault secrets; the job returns 200). Still needed: `NEXT_PUBLIC_VAPID_PUBLIC_KEY` in Vercel, then a redeploy (the user adds it in the Vercel dashboard).

**Phases 28–33 (AI helpers, then one seamless assistant "Bloom" with hands-free voice) are verified on dev.** Prod has their migrations (`20261223150711`, `20261223151108`, `20261223152513`, applied 2026-12-25 via `db query --linked --file`). Still needed: a server-only `GEMINI_API_KEY` in Vercel (free Google AI Studio key, marked Sensitive), then a redeploy; without it Bloom stays hidden. Switched from Claude to Gemini on 2026-12-25 (the user wanted $0 running cost). Update these lines whenever a phase is completed and verified.

| Phase | Scope                                                                                                                                       | Status |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 0     | Scaffold: Next.js, Tailwind, shadcn, ESLint/Prettier, Vitest, Playwright                                                                    | ✅     |
| 1     | Supabase, auth (email confirm, password reset), profiles, RLS, app shell                                                                    | ✅     |
| 2     | `lib/dates` timezone utilities and tests                                                                                                    | ✅     |
| 3     | Tasks and Today page                                                                                                                        | ✅     |
| 4     | Calendar (month/week, one-off events)                                                                                                       | ✅     |
| 5     | Day close, review, "Needs a decision" flow, history                                                                                         | ✅     |
| 6     | Hardening, custom SMTP, account deletion, privacy page, Vercel deploy                                                                       | 🚧     |
| 7     | Finance: expenses, income, categories, monthly analytics (Recharts), budgets                                                                | ✅     |
| 8     | Habits: weekly schedules, check-ins, streaks, 12-week heatmap, Today card                                                                   | ✅     |
| 9     | Journal: entries per local day, search, Today card, entries on History days                                                                 | ✅     |
| 10    | Focus timer: countdown sessions, today and 7-day totals, Today card                                                                         | ✅     |
| 11    | Workouts: log (type, minutes, effort, notes), this week, active-week streak, Today card                                                     | ✅     |
| 12    | Goals: milestones checklist, progress, target dates, achieve/archive, Today card                                                            | ✅     |
| 13    | Languages: practice log, day streak, vocabulary, flashcard review, Today card                                                               | ✅     |
| 14    | Achievements: 19 badges derived from existing data, progress, "New" celebration, Today card                                                 | ✅     |
| 15    | Installable PWA: manifest, icons, offline page via service worker, offline banner, install help                                             | ✅     |
| 16    | Data export: everything as JSON, seven CSV datasets, from Settings → Your data                                                              | ✅     |
| 17    | Repeating tasks: daily, chosen weekdays or monthly; today's copy created lazily; Repeating tab                                              | ✅     |
| 18    | Smarter flashcards: Leitner boxes (1/3/7/14/30 days), only due words reviewed, review counts on Today                                       | ✅     |
| 19    | Calendar drag-and-drop: move events between days in month and week views (desktop); tasks stay non-draggable                                | ✅     |
| 20    | Reminders: opt-in morning plan and evening reflection pushes, per-device opt-in, Edge Function sender                                       | ✅     |
| 21    | More than one currency: per-transaction currency, separate totals, no conversion                                                            | ✅     |
| 22    | Offline writes: new tasks, task ticks and habit check-ins queue on the device and sync in order                                             | ✅     |
| 23    | Notification controls (pause, quiet hours, daily limit) and the in-app bell                                                                 | ✅     |
| 24    | Celebrations (all done today, streak milestones, goal achieved) and reminders for habits left, flashcards due, weekly recap, focus complete | ✅     |
| 25    | Ideas for today (personal suggestions, "Not today") and Your patterns on History                                                            | ✅     |
| 26    | Growth garden on Today (grows with active days, never wilts) and the monthly Bloom report (`/report`)                                       | ✅     |
| 27    | Welcome flow (areas, starter habits, reminders, skip) and a simpler menu: hide unused areas (Settings → Your areas)                         | ✅     |
| 28    | AI helpers: opt-in, 30 requests a day (DB-enforced), "Tell DayBloom" quick add with confirm-before-save                                     | ✅     |
| 29    | Language coach in the journal editor: corrections, "Use corrected text", suggested words to add to vocabulary                               | ✅     |
| 30    | "Plan my day" on Today: a suggested order for today's tasks (reorder only, never moves a day)                                               | ✅     |
| 31    | "Your month, in words" on the Bloom report: a saved AI reflection from the month's numbers only                                             | ✅     |
| 32    | One assistant, Bloom: saves straight away with Undo, only adds or ticks; old AI cards removed, coach and reflection made compact            | ✅     |
| 33    | Voice: hands-free "Hey Bloom" (Web Speech API, per-device opt-in), one-tap mic, spoken replies (speechSynthesis); all free                  | ✅     |

Still postponed: Google Calendar sync (free, but needs the user to create Google OAuth credentials), Resend SMTP (needs a domain), leaked-password protection (paid Supabase plan).

## Stack and architecture

- **Next.js 16 (App Router) with TypeScript (strict)**, Tailwind CSS, shadcn/ui, Recharts (from the finance phase onward).
- **Supabase:** PostgreSQL, Auth (via `@supabase/ssr` cookies) and `pg_cron`.
  - Dev: `daybloom-dev` (ref `dltckblhqkhdxbfeuflx`, Mumbai). The CLI stays linked to dev.
  - Prod: `daybloom-prod` (ref `qgzofjctcvtkpxwvzspc`, Mumbai). Its DB password is `SUPABASE_PROD_DB_PASSWORD` in `.env.local`.
  - To migrate prod: link prod, `db push`, run the advisors, then relink dev (see `docs/deployment.md`).
  - No local Docker stack.
- **Libraries:** Zod for validation. Dates use the built-in `Intl` API via `src/lib/dates`, with no date library.
  - `@date-fns/tz` 1.5.0 was dropped: it returned wrong day boundaries when the machine's own timezone changed DST on the same day.
  - No ORM and no global state library.
- **Reads:** Server Components.
- **Writes:** Server Actions. Each one validates with Zod, writes through Supabase under RLS, then calls `revalidatePath`.
- **Client components:** only where interaction is needed.
- **Shared rules live in Postgres:** constraints, triggers, RLS, and RPC functions.
  - Examples: the `tasks_before_write` trigger (completion time, move counting), `reorder_tasks()`, `current_local_date()`, and later `close_day`.
  - Don't put business rules only in Server Actions; they must also work for any future client.
- **Deployment:** Vercel. The mobile experience is an **installable PWA** with no native app.
- **PWA:** `app/manifest.ts`, icons in `public/icons` plus `app/apple-icon.png` (regenerate with `node scripts/generate-icons.mjs`).
  - `public/sw.js` only serves `public/offline.html` when a page load fails offline. It caches nothing personal and queues no writes; bump its `CACHE` name when `offline.html` changes.
  - The worker registers in production only (`components/pwa/pwa-setup.tsx`). The proxy matcher skips `sw.js` and `offline.html` so they load signed out.
  - Offline writes (`lib/outbox.ts`, `(app)/_outbox`): only new tasks, task ticks and habit check-ins are queued, per account, in localStorage, and replayed in order by `OutboxSync` (on load, on `online`, every 30 s). All are idempotent: tasks carry a device-chosen id (`createTaskWithId`, insert ignores existing ids); ticks and check-ins set a state. Refused items are dropped, and the user is told.
  - Other forms still need a connection. Client actions must catch network errors (an uncaught throw in a transition shows the error page). Don't enable `experimental.useOffline`: it would retry every queued Server Action.

### Layout

```
src/app/(auth)/...         login, signup, password reset
src/app/(app)/...          authenticated pages (today, tasks, calendar, history, settings)
src/app/privacy/           public privacy notice (keep it in sync with what the app stores)
src/features/<domain>/     queries.ts, actions.ts, schema.ts, components/
src/components/ui/         shadcn components (generated, minimal edits)
src/components/layout/     app shell, navigation
src/lib/supabase/          server.ts, proxy.ts (add client.ts only when a client component needs Supabase)
src/lib/auth/              routes.ts (access rules), session.ts (getCurrentUser: the data access layer)
src/lib/dates/             the ONLY place for timezone/day logic (local-date.ts: days; timezone.ts: zones)
src/lib/money.ts           the ONLY place for money parsing/formatting (integer minor units)
src/types/database.ts      generated, never hand-edited
src/proxy.ts               session refresh and route guard
supabase/migrations/       all schema changes
tests/unit/                pure logic, offline
tests/db/                  RLS and trigger tests against the dev project
tests/e2e/                 Playwright (desktop and mobile)
tests/support/             test helpers (throwaway users created with the secret key)
```

Features may import from `lib/` and `components/`, and from another feature's `queries.ts` (its public read API), but never from its actions or components.
Keep `lib/dates` and the Zod schemas free of React and Next.js imports.

### Next.js 16 specifics

- This Next.js version differs from older training data. Read `node_modules/next/dist/docs/` before using an unfamiliar API (see AGENTS.md).
- Use `src/proxy.ts` (formerly middleware). It only refreshes the session and redirects. Every action and query still calls `getCurrentUser()`.
- **Cache Components is on.** Request-time reads (`cookies`, `searchParams`, `getCurrentUser`, `getProfile`) must sit inside `<Suspense>`.
  - Never await the session at the top level of a layout.
  - `createClient()` calls `connection()`, because Supabase reads the clock.

## Time and day rules

- `timestamptz` (UTC) is for moments: `completed_at`, `started_at`.
- `date` is for local calendar days: `due_date`, `local_date`.
- **The day ends at local midnight**, in the IANA timezone stored on the user's profile.
- Calendar days are `LocalDate` strings ("YYYY-MM-DD"). Use the helpers in `src/lib/dates/local-date.ts`:
  - `todayIn(tz, now)` and `toLocalDate(instant, tz)` convert an instant to a day.
  - `localDayRange(date, tz)` gives the half-open `[start, end)` for querying `timestamptz` columns.
  - `addDays`, `daysBetween`, `compareLocalDates` and `formatLocalDate` need no timezone.
  - Validate form dates with `localDateSchema`, and times with `localTimeSchema` ("HH:MM").
  - `localDateTimeToInstant(date, time, tz)` and `toLocalTime(instant, tz)` convert times of day. A repeated time (clocks went back) resolves to the earlier instant; a skipped time resolves to the moment of the jump.
  - Calendar weeks start on Monday (`startOfWeek`, `monthGrid`). This isn't a user setting yet.
- Never derive "today" from the server clock or `toISOString().slice(0,10)`. ESLint blocks the ISO-slice pattern and any date library outside `lib/dates`.
- Always pass `now` in; date helpers never read the clock.
- Unit tests run with the machine timezone set to `Pacific/Chatham`, so code that relies on the system timezone fails.
- Never add 24h in milliseconds to move a day. Use date arithmetic, which keeps daylight-saving changes correct.
- Closing a day is lazy and idempotent:
  - `close_past_days()` runs when Today or History loads (`ensurePastDaysClosed`).
  - The hourly `pg_cron` job `daybloom-close-days` (minute 5) runs `private.close_days_for_everyone()`.
  - The day snapshot (`days.summary`) is frozen at close. A planned task counts as done only if it was finished by the end of that day.
  - Closing never changes tasks.
- Reviews (mood, energy, wins, reflection) are saved with `save_day_review()`, for today and the 7 days before. Only the closing function writes `status` and `summary`.
- **Unfinished tasks are never moved automatically.** Show a friendly "Needs a decision" prompt with three choices:
  - Do it today
  - Choose a date
  - Let it go (sets the status to `dropped`)
- **Repeating tasks** (`task_series`, `features/tasks/repeat.ts`): a rule is either `days_mask` (weekdays) or `month_day` (29–31 fall on the last day of shorter months).
  - `ensure_repeating_tasks()` (SECURITY INVOKER) creates today's occurrence as an ordinary task, once per series per day (`unique (series_id, occurs_on)`). Call `ensureRepeatingTasks()` before reading tasks (Today, Tasks, Calendar).
  - Only today's occurrence is ever created: no backfilling of missed days and no future copies. Unfinished ones go through "Needs a decision" like any task.
  - `occursOn()` must match `task_series_occurs_on()` (a DB test compares them). Editing a series affects future days only; series are stopped (archived), never deleted.
- Never add snooze or postpone shortcuts. Warn the user when `times_moved >= 2`.
  - `times_moved` is maintained by a trigger: it counts moving an unfinished, dated task later or removing its date. Clients can't write it.
  - Tasks have no hard delete: "Delete" sets `deleted_at`, and "Let it go" sets status `dropped`.
- Events come in two shapes, enforced by the `events_shape` constraint:
  - Timed events store instants (`starts_at`, `ends_at`), so their local day follows the user's timezone.
  - All-day events store calendar days (`start_date`..`end_date`, inclusive) and never shift.
  - The form only creates same-day timed events, but the logic handles events that cross midnight.
  - Drag and drop (`calendar-dnd.tsx`, `moveEvent()`): only events move. Timed events keep their local times on the new day (DST-safe); all-day events shift their days. Tasks are never draggable, because dragging one later would be a postpone shortcut. Keyboard and touch users edit the event instead.
- **Money** (`src/lib/money.ts`, the only place for money logic):
  - Amounts are integer minor units (`amount_minor bigint`).
  - `parseAmount` uses string arithmetic; commas are thousands separators and a dot is the decimal point.
  - Use `formatMoney` and `currencyDigits` for display and decimal places.
  - Each user has one main currency (`profiles.currency`, set once in finance setup). A transaction may be in any other currency (Phase 21).
  - The `transactions_before_write` trigger fills in the main currency when a transaction has none (or the placeholder 'XXX').
  - Analytics, charts and budgets only sum the main currency (`inCurrency()`). Other currencies get their own totals (`otherCurrencyTotals()`), never converted: free exchange-rate sources don't cover every currency (e.g. LKR).
  - Categories are archived, never deleted; transactions are soft-deleted.
  - **Budgets** are effective-dated: a `budgets` row applies from `starts_on` (a month start) until a later row for the same scope replaces it.
    - The scope is an expense category, or overall when `category_id` is null. A null amount means removed.
    - `set_budget()` upserts. Never rewrite past months; resolve with `effectiveBudgets()` in `features/finance/budgets.ts`.
    - A budget is "near" at 80% or more, then "over". The UI always states left/over in words, with an icon.
- **Habits** (`features/habits/logic.ts` holds the streak and schedule rules):
  - `days_mask` is a 7-bit weekday schedule (bit 0 = Monday). Check-ins are `habit_logs` rows, one per habit and local day.
  - RLS only allows adding or removing check-ins for today and the 7 days before. Archived habits can't be checked in (trigger).
  - Today being unchecked doesn't break a streak. Unscheduled days are skipped, and a check-in on one counts as a bonus.
  - Habits are archived, never deleted.
- **Journal** (`features/journal`):
  - Entries belong to a local day (`local_date`), any number per day. RLS refuses future days.
  - Entries are hard-deleted (private writing that nothing references), an intended exception to soft deletes.
  - Search uses `containsFilter()`, which escapes LIKE wildcards and quotes the PostgREST value. Never interpolate raw input into `.or()`.
  - Voice typing (`components/dictation.tsx`, `dictation.ts`): the browser's Web Speech API (Chrome, Edge, Safari), in a chosen language (remembered per device; the user's Languages are offered first). Finished phrases are appended to the entry text; nothing is saved until the user saves. Audio goes to the browser's speech service, never to DayBloom (privacy page says so). Needs `microphone=(self)` in the Permissions-Policy header.
- Timers store `started_at` in the database and compute elapsed time. They never count ticks in the browser.
  - Focus sessions (`focus_sessions`): triggers stamp `started_at` and `ended_at` with the database clock (clients can't set or backdate them), and cap the end at the planned end.
  - A session nobody ends finishes at its planned end and counts in full. Starting a session closes any open one. A session counts on the local day it started.
- **Workouts** (`features/workouts`): one row per workout on a local day (RLS refuses future days). A week streak counts weeks (Monday first) with at least one workout; an empty current week doesn't break it. Hard-deleted, like journal entries and focus sessions.
- **Goals** (`features/goals`): status `active` | `achieved` | `archived`; never deleted (archive instead).
  - Progress is the share of milestones done. Finishing every milestone suggests "Mark as achieved"; it never happens automatically.
  - Triggers stamp `achieved_at` and `done_at` with the database clock and keep the first achieved moment.
  - A passed target date is stated plainly ("Target date was …"), never as a failure.
- **Languages** (`features/languages`): languages are archived, never deleted; one per name per user (case-insensitive).
  - Practice entries belong to a local day (never future). The day streak counts days with any practice; today without practice doesn't break it.
  - Words have a `learned` flag (trigger stamps `learned_at`).
  - Spaced repetition: `review_word()` moves a word up a Leitner box when remembered (1, 3, 7, 14, 30 days; `reviewIntervalDays()` mirrors it, DB-tested), back to box 1 (tomorrow) when not, and marks it learned when remembered in box 5. `due_on` null = due now.
  - The review deck is the due words, shuffled on the server. `Flashcards` keeps its own deck and count, because each answer revalidates the page.
- **Export** (`features/export`, route `app/export/route.ts`): `/export` returns everything as JSON; `/export?dataset=<key>` one CSV from `CSV_DATASETS`.
  - Reads page through `fetchAll` (PostgREST caps responses at 1000 rows) and filter by `user_id` on top of RLS. Responses are `no-store`.
  - `csvCell` neutralises formula-like text (CSV injection). New tables must be added to `ALL_TABLES`.
- **Achievements** (`features/achievements`): derived, never stored.
  - `my_achievements()` (SQL, SECURITY INVOKER) returns each code's progress and target from the caller's data. Copy lives in `definitions.ts`; a DB test keeps the codes in sync. Add new ones to both.
  - `achievement_seen` only records which unlocked ones were seen. Marking them seen must not revalidate, or the open page loses its "New" labels.

- **Reminders** (`features/reminders`, `supabase/functions/send-reminders`): opt-in, off by default; morning plan and evening reflection (only if today isn't reviewed).
  - pg_cron (`daybloom-send-reminders`, every 5 min) → `private.send_reminders()` → Edge Function (shared `REMINDERS_SECRET`, `--no-verify-jwt`) → `claim_due_reminders()` (service role only). Claiming marks the day as sent first, so nothing goes out twice; reminders over 2 hours late are skipped.
  - The service-role key stays in Supabase (function secret `SERVICE_KEY`), never in Vercel. Endpoints the push service reports as gone (404/410) are deleted.
  - Controls on `reminder_settings`: `paused`, quiet hours (`in_quiet_hours()`, may wrap past midnight; `inQuietHours()` mirrors it, DB-tested) and `daily_limit` (counted in `sent_on`/`sent_count`, morning first).
  - Kinds, in daily-limit priority: morning, evening, habits (open habits), review (words due), weekly (Sundays). One with nothing to say isn't sent and doesn't use the limit. Messages come from `private.*_message()` functions.
  - Focus completions: a push only (no bell entry, outside the limit) when a session runs to its end; `focus_sessions.notified_at` marks it. Achieving a goal adds a bell entry (trigger).
  - Every claimed reminder is also written to `notifications`, the in-app list behind the bell (`features/notifications`), so it works without push. Only the server inserts notifications; users read, mark read (`read_at`) and delete.
  - A shared device only gets the reminders of the account that subscribed it last. Headless test browsers can't subscribe to real push, so E2E covers settings; DB tests cover the claim rules.

## Database and Supabase security rules

- Every schema change is a new migration: `npx supabase migration new <name>`.
  - Never edit a migration that has already been pushed. Never change the schema through the dashboard.
- Every table has the following, with no exceptions:
  - `user_id uuid not null default auth.uid() references auth.users on delete cascade`
  - `alter table ... enable row level security`
  - policies `to authenticated` using `(select auth.uid()) = user_id` (with check on writes). Use `for all`, or only the needed commands when least privilege fits (e.g. `profiles` allows select and update only)
  - `revoke all ... from anon, authenticated`, then explicit grants (column-level where only some columns are editable)
  - an index on `user_id`
- Child tables carry `user_id` too and use composite foreign keys, e.g. `(goal_id, user_id) → goals(id, user_id)`.
- Grant no policies to `anon`.
- Store money as an integer number of minor units (`bigint`) plus a currency. Never use floats.
- Soft-delete records that carry history (`deleted_at` or `archived_at`).
- `SECURITY DEFINER` functions are allowed only when necessary. They must set `search_path = ''` and check `auth.uid()`. The only exception is triggers on `auth.users`, where no user is set.
- Revoke `execute` on trigger and helper functions from `public, anon, authenticated` so they aren't exposed through RPC.
- Internal functions go in the `private` schema, which the Data API doesn't expose.
- After a migration, run `npx supabase db advisors --linked`.
  - Accepted warnings: `close_past_days()` and `delete_my_account()`. Both are intentional SECURITY DEFINER functions that only act on `auth.uid()`.
  - Also flagged: leaked password protection (paid plan). It's on the launch checklist.
- Authorize on the server with `supabase.auth.getUser()` or `getClaims()`, never `getSession()`.
- Secrets:
  - The secret (service-role) key is server-only and may never appear in `NEXT_PUBLIC_*` variables or client code.
  - `.env.local` is never committed. Keep `.env.example` up to date.
- After each schema change, regenerate the types with `npm run db:types`.
- Supabase Auth config lives in `supabase/config.toml` and is applied with `npx supabase config push`.
  - Preview first, answering `n` to every prompt. Push only the service you changed, and never let it downgrade remote settings (OTP length, MFA, storage).
  - The free tier rejects custom email templates until custom SMTP is configured (Phase 6).
- **Account deletion:** `delete_my_account()` deletes the caller from `auth.users`, and every table cascades.
  - New tables must reference `auth.users ... on delete cascade` so deletion stays complete.
  - If a login points at a deleted account, `getProfile()` redirects to `/auth/signout`. That route signs out only if the profile is really gone.
- **Security headers** (`next.config.ts`): framing, base, form and object CSP, HSTS, `nosniff`, referrer and permissions policies (microphone allowed for this site only, for voice typing).
  - A script CSP is deliberately off: nonces would force dynamic rendering.
- **Network:** direct Postgres connections from the dev machine sometimes time out (the DB host is IPv6-only). Then apply a dev migration with `npx supabase db query --linked --file` (via the API), wrapping it with a `supabase_migrations.schema_migrations` insert in one transaction.
- **Deployment:** see `docs/deployment.md`.
  - Prod is its own Supabase project, with auth URLs set in its dashboard (never `config push` to prod).
  - Vercel gets the three `NEXT_PUBLIC_*` variables (Supabase URL, publishable key, VAPID public key) and, for AI helpers, the server-only `GEMINI_API_KEY` (marked Sensitive).
- Auth emails (signup confirmation, password reset) are sent with `createEmailLinkClient()` (implicit flow) and return to `/auth/callback`.
  - That page reads the one-time session from the URL fragment in the browser, so links work on any device.
  - Default PKCE links only work in the browser that requested them, which broke real users.
  - `/auth/confirm` stays for `?code=` links already sent, and for `token_hash` links once custom templates are enabled.

## Design system

"Forest bloom" (redesigned 2026-10-23 at the user's request; greens only for gradients and neutrals, no blue): modern, rich and calm, never a generic admin template. Tokens live in `src/app/globals.css`. Always use the tokens; don't hard-code colours.

- **Colours:**
  - Light: green-tinted page `background` #F3F7F5 with two soft green glows, white `card`, deep forest `foreground` #0F2219, emerald `primary` #047857, `muted-foreground` #4D6358, `input` #82938A (3:1 for field outlines).
  - Dark: forest-night `background` #06120D, `card` #0C1D16, `primary` #34D399. The sidebar is #05190F in both themes.
  - The **bloom** gradient (`bg-bloom`: teal #0F766E → emerald #047857 → forest #166534, stops `--bloom-from/via/to`) marks highlights only: the Today hero, the active nav item, the logo, avatars and the brand panel. White text on it passes AA.
  - The user asked for green gradients, not blue: keep gradients and neutrals green. Violet, sky, amber and rose appear only as module accents.
  - Run `node scripts/check-contrast.mjs` after any colour change; it checks every text/background pair and the non-text 3:1 pairs in both themes.
  - Colours outside the tokens must match them: `app/layout.tsx` (viewport), `app/manifest.ts`, `public/offline.html` (bump `CACHE` in `public/sw.js`) and `scripts/generate-icons.mjs` (rerun it).
- **Theme:** users choose System, Light or Dark with `ThemeSwitcher` (in the sidebar, the mobile top bar and Settings → Appearance).
  - The choice is stored per device in localStorage.
  - `THEME_SCRIPT` (`src/lib/theme.ts`) sets the `.dark` class on `<html>` before first paint.
  - Dark tokens are defined for `:root.dark, .dark`, so any subtree with the `dark` class uses them. The sidebar is dark in both themes this way.
- **Module accents** come from `ACCENT_CHIP` in `src/components/accent.ts` (tinted background + `*-ink` text). Use them for icon chips and small highlights only, never page themes:
  - sage (teal-green): planner, tasks, habits
  - peach (amber): expenses
  - lavender (violet): focus, study, languages
  - mint (sky): workouts, wellness, reflection, schedule
  - rose plus restrained `gold`: achievements, journal
  - `gold` is for icons only.
- **Surfaces:**
  - Cards and lists use the `surface` utility (≈17px radius, thin border, layered `shadow-soft`). Cards that are links add `surface-interactive` (lifts on hover and focus). shadcn `Card` matches `surface`.
  - `glass` is for the mobile top bar and the floating tab bar only.
  - Buttons and inputs use a 12px radius; primary buttons have a soft coloured shadow and press slightly.
- **Building blocks:**
  - `PageHeader` (eyebrow in `primary`, title, actions)
  - `DashboardCard` (title, accent icon chip, optional action)
  - `Section` (title, description, optional actions)
  - `EmptyState` (accent, helpful copy, optional action)
  - `ProgressRing` (`components/progress-ring.tsx`), `BrandPanel` (landing and auth)
- **Layout:**
  - Desktop has a 16rem dark sidebar with grouped navigation (`NAV_GROUPS` in `components/layout/nav-items.ts`) and `max-w-6xl` content.
  - Mobile has a frosted top bar (theme switcher and a Settings icon) and a floating tab bar: Today, Tasks, Habits, Calendar, Finance and **More** (`/more`), which lists every other page.
  - Single-column grids widen at `sm`/`lg`; touch targets are 36–40px or more; no horizontal page scrolling (the screenshot QA script checks `scrollWidth`).
- **Today:** a gradient hero (greeting, task progress ring, today's numbers, one suggested next step from `features/today/logic.ts`), quick actions, the plan and side cards, then "Across your life" module cards and the reflection.
  - Show only real data. Every module card links somewhere real; never add placeholder statistics.
  - "Ideas for today" (`features/today/suggestions.ts`, data gathered in `(app)/today/today-ideas.tsx`): at most 3 rule-based ideas from the user's own data, each with one action; "Not today" hides one for the day (per device). Never suggest postponing; a task that keeps moving gets "a smaller first step".
  - "Your patterns" on History (`features/today/insights.ts`): only with enough data, and only encouraging observations.
  - Growth garden and Bloom report (`features/garden`): `my_active_days(from, to)` and `my_month_report(month)` (SQL, SECURITY INVOKER, profile timezone) are the only source. An active day has a finished task, check-in, workout, focus session, journal entry, reflection or practice.
    - `gardenStage()` maps active days in the last 28 to seed → sprout → growing → budding → in full bloom. It never wilts or shows loss.
    - `/report?month=YYYY-MM` (no future months) shows only cards for what happened (`reportCards()`), in a scroll-snap carousel with arrow buttons.
- **Welcome and areas** (`features/profile`, `lib/modules.ts`):
  - New accounts have `profiles.onboarded_at` null, and Today redirects them to `/welcome` (outside the app shell) once: areas, starter habits, morning/evening reminder times, or "Skip for now". A trigger stamps `onboarded_at` with the database clock and keeps the first value. Existing accounts were marked welcomed.
  - `profiles.hidden_modules` lists the optional areas (`MODULES`; the `profiles_hidden_modules_known` constraint must match) left out of the sidebar, tab bar, More, Today cards, quick actions and ideas. Today, Tasks, Calendar, History, Bloom report and Settings always show. Hidden pages still open by URL and keep their data. Changed in Settings → Your areas.
  - `createTestUser()` makes already-welcomed users; pass `{ welcomed: false }` to test the welcome.
- **AI helpers** (`lib/ai/gemini.ts`, `features/assistant`): Google Gemini via `@google/genai`, server-only (Server Actions), `gemini-3.5-flash-lite` (override with `GEMINI_MODEL`; larger Flash models were far too slow on the free plan), 45 s timeout, structured output (`askForJson`: Zod → `responseJsonSchema`, reply re-checked with Zod). Free plan: Google may use requests to improve its products, so Settings and the privacy page say so; update both if a paid plan is used.
  - Off by default (`profiles.ai_enabled`, Settings → AI helpers). Every request first inserts an `ai_requests` row; its trigger refuses when AI is off (`hint ai_disabled`) or at 30 a day (`ai_limit`, `ai_daily_limit()` mirrors `AI_DAILY_LIMIT`). Clients can't update or delete those rows.
  - The model's reply is untrusted: `toOperations()`/`toProposal()` re-validate it against the user's own data (tasks and habits are numbered, never ids). Per-request details go in the user message; system prompts stay stable. User text is fenced in tags.
  - The user asked for AI that is seamless and adds no UI areas: one floating assistant, **Bloom** (`components/assistant.tsx`, mounted in the app layout only when AI is on and configured). `runAssistant()` saves straight away and returns an Undo per item (`undoAssistant()`). Bloom only adds entries, ticks tasks, checks in habits, adds journal notes or reorders today; it never deletes, moves dates or postpones (asks a question instead). Up to 5 actions a request.
  - Voice (`speech.ts`): the browser's Web Speech API. Hands-free is a per-device opt-in (`HANDS_FREE_KEY`) that listens for "Hey Bloom" (`afterWakeWord()`) while the app is open; the mic button is one-shot. Replies are read aloud with `speechSynthesis` (on the device). Nothing costs money.
  - Never send more than the feature needs; the privacy page lists what each helper sends. Without `GEMINI_API_KEY` the helpers show as unavailable.
  - Helpers: Bloom (`agent.ts`, reusing quick-add rules in `logic.ts`), language coach (`coach.ts`: one "Check my …" button in the journal editor; writes only to the textarea until the entry is saved), plan my day (asked through Bloom; `plan.ts`: `toDayPlan()` repairs the order; saved with `reorder_tasks()`, undoable), month reflection (`reflection.ts`: only `my_month_report()` numbers; written automatically inside the report banner, at most once a day for the current month; `month_reflections`, one per month, never future months).
  - E2E tests use `tests/support/fake-gemini.mjs` (a Playwright webServer at `E2E_PORT + 998`, via `GEMINI_BASE_URL`), never the real API.
- **Charts** (Recharts):
  - Follow the dataviz skill: one series per chart (no legend), bars at most 24px with 4px rounded data-ends, hairline solid gridlines.
  - Text uses text tokens, every bar gets a hover tooltip, and each chart has an `sr-only` table of its data.
  - Expense bars use `--chart-expense`, checked at 3:1 against the card in both themes by `scripts/check-contrast.mjs`. Check any new chart colour the same way.
- **Typography:** Geist. Page titles are `text-2xl sm:text-3xl font-semibold tracking-tight`; section and card titles are `font-semibold`.
- **Motion:**
  - Celebrations (`components/celebration.tsx`): `useCelebrate()` or `<CelebrateOnce onceKey>` show confetti and a bloom message (confetti skipped under reduced motion). Only for real progress: all of today's tasks done (once a day), habit streaks of 7/30/100/365, a goal achieved.
  - Short and subtle: pages fade and rise in (`(app)/template.tsx`), cards lift on hover, 200–500ms fades and zooms via `tw-animate-css`, small celebrations when finishing things.
  - Everything is disabled under `prefers-reduced-motion` in `globals.css`.
- **Accessibility:**
  - Accessible labels, keyboard navigation and visible focus rings (`ring-ring/50`).
  - Use native controls where possible (radios, selects, date inputs).
- **General rules:**
  - Use shadcn/ui first. Check `src/components/` before creating a component, and extract one once it's used twice.
  - Every data view needs loading, empty and error states.
  - Forms share their Zod schema with the Server Action and show field-level errors.
  - Gentle warnings use the `warning` token.
  - The tone is friendly and encouraging, without guilt-tripping or nudging the user to postpone.

## Commands (Windows PowerShell)

All verified on 2026-10-11. They need `.env.local` (see `.env.example`).

```powershell
npm run dev            # dev server, http://localhost:3000
npm run lint           # ESLint
npm run typecheck      # next typegen + tsc --noEmit
npm run format         # Prettier write (format:check to verify)
npm test               # Vitest unit tests (offline)
npm run test:db        # RLS/trigger tests against daybloom-dev (creates and deletes test users)
npm run test:e2e       # Playwright; builds and starts production on :3000. Port 3000 must be free:
                       # stop `npm run dev`, and check no leftover node.exe still listens on 3000
$env:E2E_PORT=3100; npm run test:e2e   # or run on :3100 while `npm run dev` keeps :3000 (allowed in Supabase redirects)
npm run build          # production build (then: npm start)
npm run db:types       # regenerate src/types/database.ts

npx supabase migration new <name>
npx supabase db advisors --linked   # security/performance lints after schema changes
npm run db:push        # apply migrations to the linked project (may prompt for SUPABASE_DB_PASSWORD from .env.local)
```

One-time setup on a new machine: `npm install`, `npx playwright install chromium`, `npx supabase login`,
`npx supabase link --project-ref dltckblhqkhdxbfeuflx`.

If PowerShell blocks npm with "running scripts is disabled", run:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## Working rules

1. **Inspect before modifying.** Read the relevant existing files, schemas and migrations before you change anything. Reuse what is already there.
2. **Stay in scope.** Implement only the current phase or task.
   - Don't add unrelated features.
   - Don't refactor or rewrite working code unless the task requires it, and say why if you do.
3. **Test all meaningful changes.**
   - Logic, especially dates and money, gets unit tests.
   - Every new table gets an RLS test proving that user B can't access user A's rows.
   - Each user flow gets one end-to-end happy path.
   - All tests share Supabase's per-IP sign-in rate limit (about 30–45 per 5 minutes in practice). The `sign_in_sign_ups` setting and the secret key don't lift it.
     - Seed and poll data with `adminClient()`, not extra sign-ins.
     - In a bulk insert every row needs the same keys: PostgREST sends missing ones as `null` (not the column default), which can fail the whole insert. Check `error` on seeds.
     - `signedInClient()` reuses one session per user and waits out a rate limit instead of failing.
     - A sudden wave of `fetch failed` errors at test setup means the network dropped. Check connectivity, then rerun.
   - In E2E tests, after navigating, wait for the new page's heading before filling fields: the previous page stays visible until the new one renders, and a field with the same label there gets filled instead.
   - The desktop sidebar's links are prefetched as soon as a page shows. A test that changes data and then clicks a sidebar link may briefly see the prefetched (older) page: reload first, or wait for the new data.
   - In E2E tests, prefer `getByRole` selectors. Cache Components keeps visited pages in the DOM, hidden, and `getByLabel`/`getByText` can match those hidden copies.
   - Any client component that uses `usePathname`, `useSearchParams` or similar URL hooks must render inside `<Suspense>`.
   - Client controls that call server actions (checkboxes, buttons) must be disabled while their transition is pending.
     - Next.js sends actions one at a time, and a second action queued behind the first was observed to be lost.
4. **Definition of done.** These must all pass: `format:check`, `lint`, `typecheck`, `test` and `build`.
   - Also `test:db` after any schema change, and `test:e2e` after any user-flow change.
5. **Finish each phase before starting the next.** Verify each phase fully, then start the next one without asking (the user's request, 2026-10-23), and report once at the end of the list. Production migrations, commits and pushes still wait for the user.
6. **Report after every task** with:
   - the files modified or created
   - the commands executed
   - the test, lint and build results (with real output, including failures)
   - remaining issues and next steps
7. **Keep this file current.** Update it when the phase changes or when we agree on an architecture or workflow change. Keep it concise.
