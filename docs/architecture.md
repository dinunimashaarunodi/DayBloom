# DayBloom architecture

A guide to how DayBloom is built: what exists today, why, and where it could improve.
It is written for two readers: the project's author preparing to explain the system in interviews,
and future Claude Code sessions that need to understand the codebase quickly.

**Snapshot date:** 2026-12-03 (commit `1924b91`, 24 migrations, up to `20261127052728`).
If code and this document disagree, the code wins. [CLAUDE.md](../CLAUDE.md) holds the working rules and the phase status.

**Legend**

| Mark | Meaning                                                                                                    |
| ---- | ---------------------------------------------------------------------------------------------------------- |
| ✅   | Existing, confirmed by reading the code or config                                                          |
| 📄   | Stated in project docs (`CLAUDE.md`, `docs/deployment.md`), not checked against a live system              |
| ❓   | Inference, not confirmed                                                                                   |
| 💡   | Proposed improvement. **Not implemented.** Only in [section 14](#14-proposed-improvements-not-implemented) |

Sections 1–13 describe **only what exists**. Every proposal is in section 14.

---

## Contents

1. [Project overview](#1-project-overview)
2. [Tech stack](#2-tech-stack)
3. [Repository structure](#3-repository-structure)
4. [System architecture](#4-system-architecture)
5. [Frontend architecture](#5-frontend-architecture)
6. [Backend architecture](#6-backend-architecture)
7. [Database schema and relationships](#7-database-schema-and-relationships)
8. [Authentication and authorization](#8-authentication-and-authorization)
9. [Application data flows](#9-application-data-flows)
10. [Features and their implementations](#10-features-and-their-implementations)
11. [Offline support and synchronization](#11-offline-support-and-synchronization)
12. [Development, testing and deployment](#12-development-testing-and-deployment)
13. [Known limitations and open questions](#13-known-limitations-and-open-questions)
14. [Proposed improvements (not implemented)](#14-proposed-improvements-not-implemented)
15. [Interview talking points](#15-interview-talking-points)
16. [Function and file index](#16-function-and-file-index)

---

## 1. Project overview

✅ DayBloom is a multi-user personal productivity and life-progress web app that installs as a PWA.
Anyone can sign up, and each user sees only their own data (enforced by Postgres row level security).

✅ Areas (each is a folder in [src/features/](../src/features/)):

| Area                        | What it does                                                                      |
| --------------------------- | --------------------------------------------------------------------------------- |
| Today                       | Dashboard: greeting hero, today's plan, module cards, ideas, reflection           |
| Tasks                       | One-off and repeating tasks, "Needs a decision" for unfinished ones               |
| Calendar                    | Month and week views, timed and all-day events, drag-and-drop on desktop          |
| Days / History              | Each past day is closed into a frozen snapshot; daily review (mood, energy, wins) |
| Habits                      | Weekly schedules, check-ins, streaks, 12-week heatmap                             |
| Journal                     | Entries per local day, search, voice typing                                       |
| Focus                       | Countdown sessions with server-side timing                                        |
| Workouts                    | Log by type, minutes and effort; weekly streak                                    |
| Goals                       | Milestones, progress, achieve or archive                                          |
| Languages                   | Practice log, vocabulary, Leitner-box flashcards                                  |
| Finance                     | Expenses, income, categories, budgets, several currencies                         |
| Achievements                | 19 badges derived from existing data (never stored)                               |
| Reminders and notifications | Opt-in Web Push plus an in-app bell                                               |
| Garden and Bloom report     | Visual progress from "active days", monthly report                                |
| Welcome and areas           | First-run onboarding; users can hide areas they don't use                         |
| Export                      | All data as JSON, or one dataset as CSV                                           |

📄 Status: phases 0–5 and 7–27 are done. Phase 6 (hardening, custom SMTP) is still open.
Live at `https://day-bloom-lilac.vercel.app` on a separate production Supabase project.

✅ Product principles that shape the code:

- The day ends at **local midnight** in the user's timezone, which is stored on their profile.
- Unfinished tasks are **never moved automatically**, and the app never offers snooze or postpone shortcuts.
- The tone is encouraging: no guilt, and nothing ever "wilts" or counts as failure.

---

## 2. Tech stack

✅ Versions are the ones installed in `node_modules` (Node v24.13.0 on the dev machine; `package.json` has no `engines` field).

| Layer                | Technology                                                           | Version                                                    | Why it's used                                                                                       |
| -------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Framework            | Next.js (App Router)                                                 | 16.4.6                                                     | Server Components for reads, Server Actions for writes, one deployable unit on Vercel               |
| UI runtime           | React                                                                | 19.3.0                                                     | `useOptimistic`, `useTransition`, `useActionState` for responsive forms                             |
| Language             | TypeScript (strict)                                                  | 5.9.3                                                      | Type safety end to end, including generated DB types                                                |
| Backend as a service | Supabase: Postgres 17, Auth, pg_cron, pg_net, Vault, Edge Functions  | `supabase-js` 2.117.3, `@supabase/ssr` 0.12.7, CLI 2.120.0 | Managed Postgres with RLS, so authorization lives in the database                                   |
| Validation           | Zod                                                                  | 4.6.7                                                      | One schema shared by each form and its Server Action                                                |
| Styling              | Tailwind CSS (via `@tailwindcss/turbopack`)                          | 4.3.3                                                      | Design tokens as CSS variables in `globals.css`                                                     |
| Components           | shadcn/ui (`base-nova` style) on `@base-ui/react`                    | 1.9.0                                                      | Accessible primitives copied into the repo                                                          |
| Class merging        | `cn` (from shadcn-ui)                                                | 0.4.0                                                      | Replaces `clsx` + `tailwind-merge`; re-exported by `src/lib/utils.ts`                               |
| Icons, motion        | `lucide-react`, `tw-animate-css`                                     | —                                                          | —                                                                                                   |
| Charts               | Recharts                                                             | 3.10.1                                                     | Finance analytics                                                                                   |
| Dates                | Built-in `Intl` API only                                             | —                                                          | `@date-fns/tz` was dropped after a DST bug (📄). ESLint bans date libraries outside `src/lib/dates` |
| Unit and DB tests    | Vitest                                                               | 5.0.3                                                      | Two projects: offline unit tests and tests against the dev Supabase project                         |
| E2E tests            | Playwright                                                           | 1.64.0                                                     | Desktop Chrome and Pixel 7                                                                          |
| Lint and format      | ESLint 9 (`eslint-config-next`), Prettier 3 with the Tailwind plugin | —                                                          | Custom rules enforce date handling                                                                  |
| Hosting              | Vercel (region `bom1`, Mumbai)                                       | —                                                          | Next to the Supabase database in Mumbai                                                             |
| Push                 | Web Push (VAPID) via `web-push` in a Deno Edge Function              | `web-push` 3.6.7                                           | Reminders without a separate server                                                                 |

Not used, on purpose: no ORM, no global state library, no date library, no separate API server.

---

## 3. Repository structure

```
DayBloom/
├─ src/
│  ├─ app/                      Next.js App Router (routes only, thin)
│  │  ├─ layout.tsx             Root HTML, fonts, theme script, PwaSetup
│  │  ├─ page.tsx               Landing page (guests only)
│  │  ├─ (auth)/                login, signup, forgot-password, reset-password
│  │  ├─ (app)/                 Signed-in pages + app shell layout
│  │  │  ├─ layout.tsx          Sidebar, mobile top bar and tab bar
│  │  │  ├─ template.tsx        Page fade-in
│  │  │  ├─ _outbox/            Offline sync (OutboxSync, replayOutboxItem)
│  │  │  └─ today, tasks, calendar, history, habits, journal, focus,
│  │  │     workouts, goals, languages, finance, achievements, report,
│  │  │     settings, more
│  │  ├─ auth/callback|confirm|signout   Email-link landing and sign-out
│  │  ├─ welcome/               Onboarding (outside the app shell)
│  │  ├─ privacy/               Public privacy notice
│  │  ├─ export/route.ts        JSON/CSV download
│  │  └─ manifest.ts            PWA manifest
│  ├─ features/<domain>/        Business code per area (see below)
│  ├─ components/               Shared UI: ui/ (shadcn), layout/, pwa/, form/
│  ├─ lib/                      Framework-light shared code
│  │  ├─ supabase/              server.ts, client.ts, proxy.ts, email-links.ts
│  │  ├─ auth/                  routes.ts (access rules), session.ts (getCurrentUser)
│  │  ├─ dates/                 local-date.ts, timezone.ts (the only date logic)
│  │  ├─ money.ts               The only money logic (integer minor units)
│  │  ├─ outbox.ts              Offline queue (localStorage)
│  │  ├─ modules.ts             Optional areas a user can hide
│  │  ├─ env.ts, theme.ts, action-state.ts, duration.ts, utils.ts
│  ├─ types/database.ts         Generated from the DB (never hand-edited)
│  └─ proxy.ts                  Request proxy (formerly "middleware")
├─ supabase/
│  ├─ migrations/               24 SQL migrations: the whole schema and its rules
│  ├─ functions/send-reminders/ Deno Edge Function (Web Push sender)
│  ├─ templates/                Email templates (token_hash links; not active yet)
│  └─ config.toml               Dev auth settings (localhost URLs)
├─ tests/
│  ├─ unit/      (28 files)     Pure logic, offline, TZ=Pacific/Chatham
│  ├─ db/        (18 files)     RLS, triggers, RPCs against the dev project
│  ├─ e2e/       (28 files)     Playwright user flows
│  ├─ support/supabase.ts       adminClient, createTestUser, signedInClient …
│  └─ load-env.ts               Loads .env.local for the DB tests
├─ public/       sw.js, offline.html, icons/
├─ scripts/      generate-icons.mjs, check-contrast.mjs
├─ docs/         deployment.md, architecture.md (this file)
└─ config        next.config.ts, vercel.json, tsconfig.json, eslint.config.mjs,
                 vitest.config.mts, playwright.config.ts, components.json, .env.example
```

### The feature module pattern ✅

Every folder in `src/features/<domain>/` follows the same shape:

| File                                                                        | Role                                                               | Rules                                              |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------- |
| `queries.ts`                                                                | Reads (`import "server-only"`), usually wrapped in React `cache()` | The only file other features may import            |
| `actions.ts`                                                                | Writes (`"use server"`)                                            | Private to the feature                             |
| `schema.ts`                                                                 | Zod schemas shared by forms and actions                            | No React or Next imports                           |
| `logic.ts` (+ `repeat.ts`, `budgets.ts`, `suggestions.ts`, `insights.ts` …) | Pure functions (streaks, progress, labels)                         | Unit-tested offline                                |
| `components/`                                                               | UI for this feature                                                | Client components only where interaction is needed |

📄 The rule that features import only each other's `queries.ts` is a convention from `CLAUDE.md`. No lint rule enforces it.

---

## 4. System architecture

```mermaid
flowchart LR
  subgraph Device["User's device"]
    B["Browser / installed PWA"]
    SW["Service worker<br/>public/sw.js"]
    LS[("localStorage<br/>outbox, theme")]
  end

  subgraph Vercel["Vercel (bom1)"]
    PX["proxy.ts<br/>session refresh + redirects"]
    RSC["Server Components<br/>(reads)"]
    SA["Server Actions<br/>(writes)"]
    RH["Route handlers<br/>/export, /auth/*"]
  end

  subgraph Supabase["Supabase (Mumbai)"]
    AUTH["Auth (GoTrue)"]
    PG[("Postgres 17<br/>RLS, triggers, RPCs")]
    CRON["pg_cron"]
    VAULT["Vault"]
    EF["Edge Function<br/>send-reminders (Deno)"]
  end

  PUSH["Browser push service<br/>(FCM / Mozilla / Apple)"]

  B -- "HTTPS page loads, RSC payloads" --> PX --> RSC
  B -- "Server Action POSTs" --> SA
  B --> RH
  RSC -- "PostgREST as the user (JWT)" --> PG
  SA -- "PostgREST / RPC as the user" --> PG
  RSC & SA & PX -- "getClaims()" --> AUTH
  B -- "email-link tokens (implicit flow)" --> AUTH
  CRON -- "hourly: close days" --> PG
  CRON -- "every 5 min: pg_net POST + secret from Vault" --> EF
  VAULT -.-> CRON
  EF -- "claim_due_reminders() as service_role" --> PG
  EF -- "VAPID-signed push" --> PUSH --> SW
  B <--> LS
```

✅ Key facts:

- The browser never talks to Postgres directly for app data. All reads and writes go through Next.js on the server, using the user's own JWT (publishable key + cookies), so **RLS applies to every query**.
  - Exception: on `/auth/callback`, the browser Supabase client (`src/lib/supabase/client.ts`) sets the session from the email link.
- The service-role key is never in Vercel or the app. Only the Edge Function holds it (as the secret `SERVICE_KEY`) and the tests (`SUPABASE_SECRET_KEY`).
- Background work (closing days, sending reminders) runs inside Supabase on pg_cron, not in Vercel.

---

## 5. Frontend architecture

### 5.1 Rendering model ✅

- **Cache Components** is on ([next.config.ts](../next.config.ts): `cacheComponents: true`, `partialPrefetching: true`).
  - Page shells are prerendered as static HTML.
  - Anything that reads the request (cookies, the session, `searchParams`) must sit inside `<Suspense>` and streams in.
- `createClient()` in [src/lib/supabase/server.ts](../src/lib/supabase/server.ts) calls `await connection()` first. Supabase reads the clock, which Cache Components forbids during prerendering.
- **Never await the session at the top level of a layout.**
  - [src/app/(app)/layout.tsx](<../src/app/(app)/layout.tsx>) renders a static shell.
  - Only `AreaNav`, `NotificationBellLoader`, `UserSummary` and `OutboxSyncLoader` read the session, each inside its own `<Suspense>`.
- Pages follow the same pattern. For example, `TodayPage` renders `<Suspense fallback={<TodaySkeleton/>}><Today/></Suspense>`, and `Today` loads data with `Promise.all`.

### 5.2 Routing and route groups ✅

| Route group                                                         | Layout           | Access                                                    |
| ------------------------------------------------------------------- | ---------------- | --------------------------------------------------------- |
| `/`                                                                 | Root             | Guests only (the proxy sends signed-in users to `/today`) |
| `(auth)` `/login`, `/signup`, `/forgot-password`, `/reset-password` | Auth card layout | `/login`, `/signup`, `/forgot-password` are guest-only    |
| `(app)` everything else                                             | App shell        | Signed in                                                 |
| `/auth/*`                                                           | Root             | Public (email links, sign-out)                            |
| `/privacy`                                                          | Root             | Public                                                    |
| `/welcome`                                                          | Root (no shell)  | Signed in; Today redirects new users here once            |
| `/export`                                                           | Route handler    | Signed in                                                 |

Access rules live in one pure module: [src/lib/auth/routes.ts](../src/lib/auth/routes.ts) (`isGuestOnlyPath`, `isPublicPath`, `safeNextPath`).

### 5.3 State management ✅

- Server state: Server Components plus `revalidatePath()` after each write. No client cache library.
- Form state: `useActionState` with the shared `ActionState` type ([src/lib/action-state.ts](../src/lib/action-state.ts): `formValues`, `validationError`). Forms show field-level Zod errors.
- Optimistic UI: `useOptimistic` + `useTransition` (for example, task ticks in `task-list.tsx`). Controls are disabled while their transition is pending, because a second queued Server Action was seen to get lost.
- Device-only state in localStorage: theme (`THEME_SCRIPT`), the offline outbox, "Not today" ideas, the dictation language, and celebration "once" keys.

### 5.4 Design system ✅

- Tokens are CSS variables in [src/app/globals.css](../src/app/globals.css) (the "Forest bloom" green palette, light and dark themes).
- Module accents come from `ACCENT_CHIP` in [src/components/accent.ts](../src/components/accent.ts).
- Building blocks: `PageHeader`, `DashboardCard`, `Section`, `EmptyState`, `ProgressRing`, `BrandPanel`, `Celebration`.
- The theme is applied before first paint by `THEME_SCRIPT` ([src/lib/theme.ts](../src/lib/theme.ts)), which is injected in the root layout.
- Contrast is checked by `node scripts/check-contrast.mjs`. Reduced motion turns off animations and confetti.

### 5.5 PWA ✅

- Manifest: [src/app/manifest.ts](../src/app/manifest.ts). Icons are generated by `scripts/generate-icons.mjs`.
- `PwaSetup` ([src/components/pwa/pwa-setup.tsx](../src/components/pwa/pwa-setup.tsx)) registers `/sw.js` in production only and captures the install prompt.
- The service worker ([public/sw.js](../public/sw.js), cache `daybloom-offline-v3`) does two things:
  1. Shows `offline.html` when a page navigation fails. It **caches nothing personal**.
  2. Shows push notifications and opens the app when one is tapped.
- `next.config.ts` serves `sw.js` with `no-store`, so fixes reach installed apps. The proxy matcher skips `sw.js` and `offline.html`, so they load signed out.

---

## 6. Backend architecture

### 6.1 Layers ✅

```mermaid
flowchart TB
  UI["Client component<br/>(form, checkbox)"] -->|"FormData / args"| SA
  subgraph Next["Next.js server"]
    SA["Server Action (actions.ts)<br/>1. getCurrentUser()<br/>2. Zod safeParse<br/>3. Supabase write<br/>4. revalidatePath()"]
    Q["Query (queries.ts)<br/>getCurrentUser() + select<br/>React cache() per request"]
    L["Pure logic (logic.ts)"]
  end
  subgraph DB["Postgres"]
    RLS["RLS policies<br/>(select auth.uid()) = user_id"]
    TRG["BEFORE triggers<br/>normalize, stamp clocks, guard"]
    RPC["RPC functions<br/>close_past_days, ensure_repeating_tasks,<br/>review_word, set_budget, my_achievements …"]
    CON["Constraints<br/>check, unique, composite FKs"]
  end
  SA --> RLS --> TRG --> CON
  SA --> RPC
  Q --> RLS
  Q --> L --> RSCs["Server Component render"]
```

### 6.2 "Business rules live in Postgres" ✅

This is the main architectural decision. The goal is that any future client (a native app, a script) gets the same guarantees, so Server Actions only validate input and give friendly errors.

| Rule                                                                                       | Where it's enforced                                                        |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `completed_at` follows `status`; `times_moved` counts postponements                        | `tasks_before_write` trigger                                               |
| Clients can't write server fields (`times_moved`, `completed_at`, `summary` …)             | Column-level `grant insert (...)` / `grant update (...)`                   |
| An event is either timed or all-day, never both                                            | `events_shape` check constraint                                            |
| Focus session times come from the database clock and are capped at the planned end         | `focus_sessions_before_insert` and `focus_sessions_before_update` triggers |
| Only one open focus session per user                                                       | Unique partial index `focus_sessions_one_open_idx`                         |
| Check-ins only for today and the 7 days before; never for archived habits                  | RLS policy + `habit_logs_before_insert` trigger                            |
| Journal entries, workouts and practice entries can't be in the future                      | RLS / triggers using `current_local_date()`                                |
| Goal `achieved_at` / milestone `done_at` are stamped by the database and match their flags | Triggers + `*_shape` check constraints                                     |
| Day snapshots are frozen at close                                                          | Only `private.close_days_for_user` writes `status` and `summary`           |
| `onboarded_at` stamped once                                                                | `private.profiles_stamp_onboarded` trigger                                 |
| Missing transaction currency filled from the profile                                       | `transactions_before_write` trigger                                        |

### 6.3 Server Actions ✅

The canonical shape, from [src/features/tasks/actions.ts](../src/features/tasks/actions.ts) (`createTask`):

```ts
await getCurrentUser()                               // auth (redirects if signed out)
const values = formValues(formData, ["title", "dueDate"])
const parsed = createTaskSchema.safeParse(values)    // Zod, shared with the form
if (!parsed.success) return validationError(parsed.error, values)
const supabase = await createClient()                // user's JWT, so RLS applies
const { error } = await supabase.from("tasks").insert({...})
if (error) return { status: "error", message: SAVE_ERROR, values }
revalidateTaskPages()                                // revalidatePath("/today"), ("/tasks","layout")
```

Actions called from buttons or checkboxes return `MutationResult = { error?: string }` instead of `ActionState`.

### 6.4 Route handlers ✅

| Route                                                 | Purpose                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [src/app/export/route.ts](../src/app/export/route.ts) | `GET /export` returns all data as JSON. `?dataset=<key>` returns one CSV from `CSV_DATASETS`. Rows are read through `fetchAll` (PostgREST caps responses at 1000 rows), filtered by `user_id` on top of RLS, and sent `no-store`. `csvCell` neutralises formula injection |
| `src/app/auth/confirm/route.ts`                       | Verifies `?code=` / `token_hash` links                                                                                                                                                                                                                                    |
| `src/app/auth/signout/route.ts`                       | Signs out. With `reason=account-missing`, it signs out only if the profile is really gone                                                                                                                                                                                 |

### 6.5 Scheduled and background jobs ✅

| Job                       | Schedule                         | What it runs                                                                 |
| ------------------------- | -------------------------------- | ---------------------------------------------------------------------------- |
| `daybloom-close-days`     | `5 * * * *` (hourly at minute 5) | `private.close_days_for_everyone()`                                          |
| `daybloom-send-reminders` | `*/5 * * * *`                    | `private.send_reminders()`, which makes a `pg_net` POST to the Edge Function |

### 6.6 Edge Function ✅

[supabase/functions/send-reminders/index.ts](../supabase/functions/send-reminders/index.ts) runs on Deno.

- It imports `npm:@supabase/supabase-js@2.58.0` and `npm:web-push@3.6.7`.
- It's deployed with `--no-verify-jwt` and checks `Authorization: Bearer <REMINDERS_SECRET>` itself, with a constant-time comparison (`sameSecret`).
- As `service_role`, it calls `claim_due_reminders()`, sends each push, and deletes subscriptions the push service reports as gone (404 or 410).
- Its secrets are `REMINDERS_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` and `SERVICE_KEY`.
- It's excluded from `tsconfig.json` and ESLint, because it uses Deno imports.

---

## 7. Database schema and relationships

### 7.1 Conventions (every table) ✅

- `user_id uuid not null default auth.uid() references auth.users on delete cascade`. Inserts don't send `user_id`; the default fills it in.
- `enable row level security`, with policies `to authenticated` using `(select auth.uid()) = user_id`. The `(select …)` wrapper lets Postgres evaluate it once per query.
- `revoke all … from anon, authenticated`, then explicit grants, often column-level.
- An index that starts with `user_id`.
- Child tables carry `user_id` too and reference the parent through a **composite foreign key** `(parent_id, user_id) → parent(id, user_id)`. This makes it impossible to attach a row to another user's parent, even through a bug. Parents declare `unique (id, user_id)` so the composite key can work.
- `timestamptz` for moments (`completed_at`, `started_at`); `date` for local calendar days (`due_date`, `local_date`).
- Money is `amount_minor bigint` plus a `currency text` (ISO 4217). Never floats.
- Soft deletes (`deleted_at`, `archived_at`) on data that carries history. Hard deletes for private records nothing refers to (journal entries, workouts, focus sessions, practice entries).
- Helper and trigger functions have `revoke execute … from public, anon, authenticated`. Internal ones live in the `private` schema, which the Data API doesn't expose.

### 7.2 Entity relationship diagram ✅

```mermaid
erDiagram
  AUTH_USERS ||--|| profiles : "1:1 (handle_new_user)"
  AUTH_USERS ||--o| reminder_settings : "0..1"
  AUTH_USERS ||--o{ push_subscriptions : ""
  AUTH_USERS ||--o{ notifications : ""
  AUTH_USERS ||--o{ tasks : ""
  AUTH_USERS ||--o{ task_series : ""
  AUTH_USERS ||--o{ events : ""
  AUTH_USERS ||--o{ days : ""
  AUTH_USERS ||--o{ finance_categories : ""
  AUTH_USERS ||--o{ transactions : ""
  AUTH_USERS ||--o{ budgets : ""
  AUTH_USERS ||--o{ habits : ""
  AUTH_USERS ||--o{ journal_entries : ""
  AUTH_USERS ||--o{ focus_sessions : ""
  AUTH_USERS ||--o{ workouts : ""
  AUTH_USERS ||--o{ goals : ""
  AUTH_USERS ||--o{ languages : ""
  AUTH_USERS ||--o{ achievement_seen : ""

  task_series ||--o{ tasks : "(series_id,user_id) one per occurs_on"
  finance_categories ||--o{ transactions : "(category_id,user_id) nullable"
  finance_categories ||--o{ budgets : "(category_id,user_id) null = overall"
  habits ||--o{ habit_logs : "(habit_id,user_id) cascade"
  goals ||--o{ goal_milestones : "(goal_id,user_id) cascade"
  languages ||--o{ language_practice : "(language_id,user_id) cascade"
  languages ||--o{ language_words : "(language_id,user_id) cascade"

  profiles {
    uuid user_id PK
    text display_name
    text timezone "IANA, default UTC"
    text currency "main currency, set once"
    timestamptz onboarded_at
    text_array hidden_modules
  }
  tasks {
    uuid id PK
    text title
    text status "todo | done | dropped"
    text priority
    date due_date "local day, null = someday"
    timestamptz completed_at "trigger"
    int times_moved "trigger"
    float position
    uuid series_id FK
    date occurs_on
    timestamptz deleted_at
  }
  task_series {
    uuid id PK
    smallint days_mask "bit0 = Monday"
    smallint month_day "1-31"
    date starts_on
    date ends_on
    timestamptz archived_at
  }
  events {
    uuid id PK
    bool all_day
    timestamptz starts_at "timed"
    timestamptz ends_at "timed"
    date start_date "all-day"
    date end_date "all-day, inclusive"
  }
  days {
    uuid id PK
    date local_date "unique per user"
    text status "open | closed"
    jsonb summary "frozen at close"
    smallint mood
    smallint energy
    text wins
    text reflection
  }
  transactions {
    uuid id PK
    text kind "expense | income"
    bigint amount_minor
    text currency
    date occurred_on
    uuid category_id FK
  }
  budgets {
    uuid id PK
    uuid category_id FK
    date starts_on "month start"
    bigint amount_minor "null = removed"
  }
  habit_logs {
    uuid id PK
    uuid habit_id FK
    date local_date "unique per habit"
  }
  focus_sessions {
    uuid id PK
    smallint planned_minutes
    timestamptz started_at "DB clock"
    timestamptz ended_at
    timestamptz notified_at
  }
  language_words {
    uuid id PK
    text term
    smallint box "Leitner 0-5"
    date due_on
    bool learned
  }
  reminder_settings {
    uuid user_id PK
    bool paused
    time quiet_start
    time quiet_end
    smallint daily_limit
  }
```

### 7.3 Table reference ✅

| Table                                              | Migration                                                         | Notes                                                                                                                                                                    |
| -------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `profiles`                                         | `init_profiles` (+ `transaction_currencies`, `welcome_and_areas`) | PK is `user_id`. Created by the `on_auth_user_created` trigger from signup metadata (timezone validated against `pg_timezone_names`, else `UTC`). Select and update only |
| `tasks`                                            | `tasks` (+ `repeating_tasks`, `offline_task_ids`)                 | Soft-deleted. `unique (series_id, occurs_on)` stops duplicate repeats                                                                                                    |
| `task_series`                                      | `repeating_tasks`                                                 | Exactly one rule: `days_mask` xor `month_day`. Archived, never deleted                                                                                                   |
| `events`                                           | `events`                                                          | `events_shape` check. Timed events up to 7 days long, all-day up to 366                                                                                                  |
| `days`                                             | `days`                                                            | `unique (user_id, local_date)`. `days_closed_shape`: closed ⇔ `closed_at` and `summary` set                                                                              |
| `finance_categories`                               | `finance`                                                         | Expense or income kind. Unique active name. Archived, never deleted                                                                                                      |
| `transactions`                                     | `finance` (+ currency migrations)                                 | Soft-deleted. `amount_minor` between 1 and 10¹²                                                                                                                          |
| `budgets`                                          | `budgets`                                                         | Effective-dated rows. Unique per scope and month. Written by `set_budget()`                                                                                              |
| `habits`, `habit_logs`                             | `habits`                                                          | `days_mask` 1–127. One log per habit per day                                                                                                                             |
| `journal_entries`                                  | `journal`                                                         | Hard-deleted                                                                                                                                                             |
| `focus_sessions`                                   | `focus_sessions` (+ `notified_at`)                                | Hard-deleted. At most one open per user                                                                                                                                  |
| `workouts`                                         | `workouts`                                                        | Hard-deleted                                                                                                                                                             |
| `goals`, `goal_milestones`                         | `goals`                                                           | Goals are never deleted (archived instead)                                                                                                                               |
| `languages`, `language_practice`, `language_words` | `languages` (+ `word_review_schedule`)                            | Language names unique per user, case-insensitive                                                                                                                         |
| `achievement_seen`                                 | `achievements`                                                    | PK `(user_id, code)`. Achievements themselves are computed                                                                                                               |
| `reminder_settings`, `push_subscriptions`          | `reminders` (+ `notification_center`, `more_reminders`)           | `unique (user_id, endpoint)`                                                                                                                                             |
| `notifications`                                    | `notification_center`                                             | Only the server inserts. Users read, mark read and delete                                                                                                                |

### 7.4 Database functions ✅

**SECURITY INVOKER (run as the caller, so RLS applies):**

- `current_local_date()`
- `reorder_tasks(uuid[])`
- `save_day_review(...)`
- `ensure_repeating_tasks()`
- `task_series_occurs_on(...)`
- `set_budget(...)`
- `ensure_default_finance_categories()`
- `review_word(word_id, remembered)` and `word_review_interval(box)`
- `my_achievements()`
- `my_active_days(from, to)` and `my_month_report(month_start)`
- `in_quiet_hours(at, start, end)`
- `claim_due_reminders()`: invoker, but granted **only to `service_role`**
- `private.send_reminders()`

**SECURITY DEFINER (all set `search_path = ''`):**

| Function                                                                                             | Why it needs DEFINER                                      | Guard                                                   |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------- |
| `public.handle_new_user()`                                                                           | A trigger on `auth.users`, so no user is set              | Uses `new.id`                                           |
| `public.close_past_days()`                                                                           | Users can't write `status` or `summary`                   | Raises if `auth.uid()` is null; acts only on the caller |
| `public.delete_my_account()`                                                                         | Users can't delete from `auth.users`                      | Deletes only `auth.uid()`                               |
| `private.close_days_for_user(uuid)`, `private.day_summary(...)`, `private.close_days_for_everyone()` | Called by the two above or by cron                        | In `private`; `execute` revoked                         |
| `private.goal_achieved_notification()`                                                               | A trigger that inserts into `notifications` (users can't) | Trigger only                                            |

📄 The advisors' accepted warnings are `close_past_days()` and `delete_my_account()`.

---

## 8. Authentication and authorization

### 8.1 Components ✅

| Piece                         | File                                                                                       | Role                                                                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `proxy()` → `updateSession()` | [src/proxy.ts](../src/proxy.ts), [src/lib/supabase/proxy.ts](../src/lib/supabase/proxy.ts) | On every matched request: `getClaims()` (validates and refreshes the JWT, rewrites cookies), then redirects. Signed out on a private path → `/login?next=…`. Signed in on a guest-only path → `/today` |
| `getCurrentUser()`            | [src/lib/auth/session.ts](../src/lib/auth/session.ts)                                      | **The data access layer.** `cache()`d per request, uses `getClaims()` (never `getSession()`), redirects to `/login` when signed out. Every query and action calls it                                   |
| `getProfile()`                | [src/features/profile/queries.ts](../src/features/profile/queries.ts)                      | Reads the profile. If it's missing (account deleted elsewhere), redirects to `/auth/signout?reason=account-missing`                                                                                    |
| `createClient()` (server)     | [src/lib/supabase/server.ts](../src/lib/supabase/server.ts)                                | `@supabase/ssr` client with the publishable key and the request's cookies                                                                                                                              |
| `createClient()` (browser)    | [src/lib/supabase/client.ts](../src/lib/supabase/client.ts)                                | Used only by `EmailLinkHandler`                                                                                                                                                                        |
| `createEmailLinkClient()`     | [src/lib/supabase/email-links.ts](../src/lib/supabase/email-links.ts)                      | Implicit-flow client with no session, used to send signup and reset emails                                                                                                                             |
| Auth actions                  | [src/features/auth/actions.ts](../src/features/auth/actions.ts)                            | `signIn`, `signUp`, `requestPasswordReset`, `updatePassword`, `signOut`, `deleteAccount`                                                                                                               |
| Access rules                  | [src/lib/auth/routes.ts](../src/lib/auth/routes.ts)                                        | `GUEST_ONLY`, `PUBLIC_PATHS`, `PUBLIC_PREFIXES`; `safeNextPath()` blocks open redirects (`//evil.com`, `/\`, other origins)                                                                            |

### 8.2 Defense in depth ✅

1. **Proxy:** a UX convenience only (redirects). It's not trusted for security.
2. **`getCurrentUser()`** in every query and action.
3. **RLS** in Postgres: the real enforcement. Even a bug in the app can't read another user's rows.
4. **Column grants and triggers** stop users writing server-owned fields.
5. Explicit `.eq("user_id", user.id)` filters on many reads (for example, export and profile), on top of RLS.

### 8.3 Signup and email-link flow ✅

Why implicit flow: the default PKCE links only work in the browser that asked for the email. Opening the email on a phone or in the Gmail app failed for real users (📄). Supabase's free tier doesn't allow custom templates (`token_hash` links) until custom SMTP is set up.

```mermaid
sequenceDiagram
  actor U as User
  participant B as Browser
  participant SA as signUp (Server Action)
  participant A as Supabase Auth
  participant DB as Postgres
  participant CB as /auth/callback (EmailLinkHandler)

  U->>B: Fill signup form (email, password, name)
  B->>SA: FormData + detected timezone
  SA->>A: auth.signUp via createEmailLinkClient()<br/>data {display_name, timezone}, emailRedirectTo
  A->>DB: insert auth.users
  DB->>DB: trigger on_auth_user_created → handle_new_user()<br/>insert profiles (timezone validated)
  A-->>U: Confirmation email (implicit-flow link)
  U->>CB: Opens link on any device<br/>#access_token=…&refresh_token=…
  CB->>CB: Read fragment, strip it from history (replaceState)
  CB->>A: setSession(access, refresh) via browser client
  A-->>B: Session cookies
  CB->>B: router.replace(safeNextPath(next))
  B->>B: /today → onboarded_at null → redirect /welcome
```

### 8.4 Account deletion ✅

`deleteAccount` (Zod confirmation phrase `DELETE_CONFIRMATION`) → RPC `delete_my_account()` → `delete from auth.users where id = auth.uid()`. Every table cascades from `auth.users`, so all data goes with it.

### 8.5 Security headers ✅

[next.config.ts](../next.config.ts) sets:

- **CSP:** `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`. There's **no `script-src`**, on purpose: nonces would force dynamic rendering.
- `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- `Permissions-Policy`, with the microphone allowed for this site only (voice typing).
- HSTS for 2 years, including subdomains. `poweredByHeader: false`.

---

## 9. Application data flows

### 9.1 A page read (Today) ✅

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as proxy.ts
  participant N as Next.js (RSC)
  participant DB as Postgres

  B->>P: GET /today
  P->>P: getClaims() (refresh cookies)
  P->>N: continue
  N-->>B: Static shell (prerendered) + Suspense fallbacks
  N->>DB: getUserToday() → getProfile() (timezone, onboarded_at, hidden_modules)
  N->>DB: rpc ensure_repeating_tasks()
  N->>DB: rpc close_past_days() (ensurePastDaysClosed)
  par parallel
    N->>DB: tasks (today / overdue / upcoming)
    N->>DB: events in localDayRange(today, tz)
    N->>DB: days row, habits + logs, focus sessions
  end
  N->>N: pure logic: suggestNextStep, greeting, streaks
  N-->>B: Streamed RSC chunks fill the Suspense boundaries
```

"Today" is always `todayIn(profile.timezone, new Date())` ([src/lib/dates/local-date.ts](../src/lib/dates/local-date.ts)). It's never derived from the server clock's date or `toISOString().slice(0,10)`, and ESLint bans the latter.

### 9.2 A write (tick a task) ✅

```mermaid
sequenceDiagram
  participant C as TaskList (client)
  participant SA as setTaskDone (Server Action)
  participant DB as Postgres

  C->>C: isOffline()? → queueChange (see section 11)
  C->>C: startTransition + applyOptimistic (checkbox disabled while pending)
  C->>SA: setTaskDone(id, done)
  SA->>SA: getCurrentUser(), Zod parse
  SA->>DB: update tasks set status (RLS: own rows; column grant)
  DB->>DB: tasks_before_write: completed_at = now() / null
  SA->>SA: revalidatePath("/today"), ("/tasks","layout")
  SA-->>C: {} or {error}
  Note over C: network throw → keepForLater (queue it)
```

### 9.3 Closing a day ✅

```mermaid
flowchart LR
  A["Today / History load<br/>ensurePastDaysClosed()"] --> B["rpc close_past_days()<br/>(DEFINER, auth.uid())"]
  C["pg_cron hourly :05"] --> D["private.close_days_for_everyone()"]
  B --> E["private.close_days_for_user(uid)"]
  D --> E
  E --> F{"each past day with activity<br/>(due tasks, completions, events, open days)<br/>not yet closed"}
  F --> G["insert/upsert days<br/>status=closed, summary=private.day_summary()"]
```

- It's lazy and safe to run twice: closed days are never touched again (`where public.days.status = 'open'`).
- In the snapshot, a planned task counts as done only if it was finished by the end of that local day.
- **Closing never changes tasks.** Unfinished ones show up on Today as "Needs a decision" (`decideTask`: do it today / choose a date / let it go → `dropped`).

### 9.4 Reminders pipeline ✅

```mermaid
sequenceDiagram
  participant CR as pg_cron (*/5)
  participant SR as private.send_reminders()
  participant EF as Edge Function
  participant DB as claim_due_reminders()
  participant PS as Push service
  participant SW as Service worker

  CR->>SR: run
  SR->>SR: read function URL + secret from Vault (no-op if missing)
  SR->>EF: pg_net POST, Bearer REMINDERS_SECRET
  EF->>EF: sameSecret() check
  EF->>DB: rpc as service_role
  DB->>DB: per user in local time: not paused, not quiet hours,<br/>enabled kinds due within 2h, not sent today,<br/>message not null, within daily_limit (priority order)
  DB->>DB: mark last_*_on + sent_count (claim before send → never twice)
  DB->>DB: insert notifications (in-app bell)
  DB->>DB: focus sessions finished in last 15 min → notified_at
  DB-->>EF: rows (latest subscription per endpoint)
  EF->>PS: web-push (VAPID)
  PS-->>EF: 404/410 → delete subscription
  PS->>SW: push event → showNotification
```

Reminder kinds, in daily-limit priority: morning (1), evening (2, only if today isn't reviewed), habits (3), review (4, words due), weekly (5, Sundays). Focus completions are push-only and don't count toward the limit. Achieving a goal adds a bell entry through a trigger.

### 9.5 Export ✅

`GET /export[?dataset=key]` → `getUserToday()` (for the file name) → `getFullExport()` or `getDatasetRows()` → `fetchAll` pages of 1000 → JSON or `toCsv()` → `Content-Disposition: attachment`, `no-store`.

---

## 10. Features and their implementations

Every feature has `queries.ts`, `actions.ts`, `schema.ts`, `logic.ts` and `components/` unless noted. Function names are listed in [section 16](#16-function-and-file-index).

| Feature                   | Key implementation points ✅                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tasks**                 | `times_moved` is maintained by a trigger; the UI warns at ≥ 2 (`shouldWarnAboutMoves`). "Delete" sets `deleted_at`; "Let it go" sets `dropped`. `reorder_tasks()` RPC with `position double precision`.                                                                                                                                                                                                    |
| **Repeating tasks**       | `task_series` with a `days_mask` or `month_day` rule (29–31 fall on the last day of shorter months). `ensure_repeating_tasks()` creates **only today's** occurrence, once (`unique (series_id, occurs_on)`). No backfill, no future copies. `occursOn()` in `repeat.ts` mirrors `task_series_occurs_on()`, and a DB test compares them.                                                                    |
| **Calendar**              | Timed events store instants; all-day events store dates. `eventOccursOn`, `groupByDay`. Drag-and-drop (`calendar-dnd.tsx`, `moveEvent`, `moveEventToDay`): only events move, timed events keep their local times (DST-safe), and tasks never drag (that would be a postpone shortcut).                                                                                                                     |
| **Days / History**        | `save_day_review()` for today and the 7 days before (`REVIEW_WINDOW_DAYS`). History pages through `historyCursorSchema`. "Your patterns" (`today/insights.ts`): encouraging observations only, and only with enough data.                                                                                                                                                                                  |
| **Habits**                | `days_mask` (bit 0 = Monday). `currentStreak`/`bestStreak`: unscheduled days are skipped, and an unchecked today doesn't break a streak. Milestones at 7, 30, 100 and 365 trigger a celebration.                                                                                                                                                                                                           |
| **Journal**               | Any number of entries per local day; no future days (RLS). Search uses `containsFilter()`, which escapes LIKE wildcards and quotes the PostgREST value. Voice typing uses the browser's Web Speech API (`components/dictation.tsx`); audio never reaches DayBloom.                                                                                                                                         |
| **Focus**                 | The database stamps `started_at` and `ended_at` and caps the end. Elapsed time is computed from `started_at` (`focusedSeconds`, `remainingSeconds`), not counted in the browser. Starting a session closes any open one.                                                                                                                                                                                   |
| **Workouts**              | One row per workout per local day. `weekStreak`: an empty current week doesn't break it.                                                                                                                                                                                                                                                                                                                   |
| **Goals**                 | Progress is the share of milestones done. `readyToAchieve` suggests achieving, never automatically. A passed target date is shown as plain information (`targetLabel`).                                                                                                                                                                                                                                    |
| **Languages**             | Leitner boxes with intervals of 1, 3, 7, 14 and 30 days. `review_word()` moves a word up a box, or back to box 1 when it isn't remembered; remembering in box 5 marks it learned. `reviewIntervalDays()` mirrors the SQL (DB-tested). The deck is shuffled on the server (`reviewDeck`).                                                                                                                   |
| **Finance**               | `parseAmount` uses string arithmetic; `formatMoney` and `currencyDigits` ([src/lib/money.ts](../src/lib/money.ts)). Analytics only sum the main currency (`inCurrency`); other currencies get separate totals (`otherCurrencyTotals`) and are **never converted**. Budgets are effective-dated (`effectiveBudgets`, `budgetStatus`: "near" at 80%). Charts in Recharts, each with an `sr-only` data table. |
| **Achievements**          | `my_achievements()` computes progress for 19 codes. The copy is in `definitions.ts`, and a DB test keeps the codes in sync. `achievement_seen` only records which were seen. Marking them seen doesn't revalidate, so "New" labels stay on the open page.                                                                                                                                                  |
| **Notifications**         | Bell UI (`NotificationBellLoader`). `markAllNotificationsRead`, `dismissNotification`.                                                                                                                                                                                                                                                                                                                     |
| **Reminders**             | Settings (`saveReminderSettings`), per-device subscription (`device-push.tsx`, `savePushSubscription`, `vapidKeyToBytes`). `inQuietHours()` mirrors the SQL `in_quiet_hours()` (wraps past midnight).                                                                                                                                                                                                      |
| **Today**                 | Hero with a progress ring, `suggestNextStep`, `greeting`, `encouragement`. "Ideas for today": up to 3 rule-based ideas (`buildSuggestions`, `MAX_SUGGESTIONS`); "Not today" hides one for the day on this device; never suggests postponing. Module cards respect `hidden_modules`.                                                                                                                        |
| **Garden / Bloom report** | `my_active_days()` and `my_month_report()` are the only sources. `gardenStage()` maps active days in the last 28 to seed → sprout → growing → budding → in full bloom. It never wilts. `/report?month=YYYY-MM` is a scroll-snap carousel (`reportCards`).                                                                                                                                                  |
| **Welcome / areas**       | `/welcome` (areas, starter habits, reminder times, skip). `completeWelcome`, `skipWelcome`, `saveAreas`. `MODULES` in [src/lib/modules.ts](../src/lib/modules.ts) must match the `profiles_hidden_modules_known` constraint. Hidden pages still open by URL.                                                                                                                                               |
| **Export**                | See 9.5. New tables must be added to `ALL_TABLES`.                                                                                                                                                                                                                                                                                                                                                         |
| **Celebrations**          | [src/components/celebration.tsx](../src/components/celebration.tsx): `useCelebrate()`, `<CelebrateOnce onceKey>`. Shown only for real progress (all of today's tasks done, streak milestones, goal achieved). No confetti under reduced motion.                                                                                                                                                            |

### Time and date handling (cross-cutting) ✅

[src/lib/dates/local-date.ts](../src/lib/dates/local-date.ts) and [timezone.ts](../src/lib/dates/timezone.ts) hold the only date logic:

- `LocalDate` is a `"YYYY-MM-DD"` string.
- `todayIn(tz, now)` and `toLocalDate(instant, tz)` turn an instant into a day.
- `localDayRange(date, tz)` gives a half-open `[start, end)` range of instants for querying `timestamptz` columns.
- `localDateTimeToInstant(date, time, tz)`: a repeated time (clocks went back) resolves to the earlier instant; a skipped time resolves to the moment of the jump.
- `addDays`, `daysBetween`, `startOfWeek` (Monday), `monthGrid`.
- Helpers **never read the clock**: `now` is always passed in.
- Days are never moved by adding 24 hours of milliseconds; calendar arithmetic keeps DST changes correct.
- Unit tests run with `TZ=Pacific/Chatham` (UTC+12:45/+13:45, with DST), so code that accidentally uses the machine's timezone fails.

---

## 11. Offline support and synchronization

### 11.1 Scope ✅

Only three changes can be made offline. Everything else needs a connection.

| Change                   | `kind`        | Why it's safe to replay                                                                                            |
| ------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------ |
| New task                 | `createTask`  | The device chooses the id (`crypto.randomUUID()`); the server upserts with `ignoreDuplicates` (`createTaskWithId`) |
| Tick or untick a task    | `setTaskDone` | Sets a state, not a toggle                                                                                         |
| Habit check-in on or off | `setCheckIn`  | Sets a state for `(habit, date)`                                                                                   |

### 11.2 Components ✅

| Piece                  | File                                                                                                                                               | Role                                                                                                                                                                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Queue (pure + storage) | [src/lib/outbox.ts](../src/lib/outbox.ts)                                                                                                          | `enqueue` (a newer change to the same target replaces the older one), `queueChange`, `removeQueued`, `outboxItems`, `subscribeOutbox` (also listens to `storage` events from other tabs), `setOutboxUser`, `isOffline`, `pendingTaskDone`, `pendingCheckIns` |
| Storage                | localStorage key `PREFIX + userId`                                                                                                                 | **Per account**, so a shared device doesn't replay one user's changes as another                                                                                                                                                                             |
| Producers              | `quick-add-task.tsx`, `task-list.tsx`, `habit-list.tsx`                                                                                            | Queue when `isOffline()` is true, **or** when the Server Action throws (connection dropped mid-request). Pending items are overlaid on the UI through `useSyncExternalStore`                                                                                 |
| Sync loop              | [src/app/(app)/_outbox/outbox-sync.tsx](<../src/app/(app)/_outbox/outbox-sync.tsx>) (`OutboxSync`, loaded by `OutboxSyncLoader` in the app layout) | Flushes on mount, on the `online` event, every 30 s while items wait, and when the queue changes. Sends in order; a throw stops the loop (retry later); `router.refresh()` after successful sends                                                            |
| Replay action          | [src/app/(app)/_outbox/actions.ts](<../src/app/(app)/_outbox/actions.ts>) (`replayOutboxItem`)                                                     | Zod discriminated union → calls the normal action (`createTaskWithId`, `setTaskDone`, `setCheckIn`). An `error` result → `"refused"` (dropped, and the user sees a banner)                                                                                   |
| Offline banner         | `components/pwa/offline-banner.tsx`                                                                                                                | Tells the user they're offline                                                                                                                                                                                                                               |

```mermaid
sequenceDiagram
  participant UI as TaskList / HabitList / QuickAdd
  participant OB as lib/outbox (localStorage)
  participant OS as OutboxSync
  participant RA as replayOutboxItem
  participant DB as Postgres

  UI->>UI: isOffline() or action threw
  UI->>OB: queueChange(change) (dedupe same target)
  OB-->>UI: listeners → overlay pending state
  Note over OS: on mount / "online" / every 30 s / queue change
  loop items in order
    OS->>RA: replayOutboxItem(first)
    alt network error (throw)
      RA--xOS: stop, keep the item
    else server result
      RA->>DB: normal action (RLS, triggers)
      RA-->>OS: saved | refused
      OS->>OB: removeQueued(key)
    end
  end
  OS->>OS: router.refresh() if any saved
```

### 11.3 Deliberate non-choices ✅ / 📄

- `experimental.useOffline` is **not** enabled: it would retry every queued Server Action, and most aren't safe to repeat.
- The service worker caches no pages or data, so nothing personal sits in Cache Storage.
- Conflict resolution is "last write wins" at the row level. Because the changes set states, replaying a stale tick simply sets that state.

---

## 12. Development, testing and deployment

### 12.1 Commands ✅ ([package.json](../package.json))

| Script                    | Does                                                   |
| ------------------------- | ------------------------------------------------------ |
| `dev`, `build`, `start`   | Next.js                                                |
| `lint`                    | ESLint (Next core-web-vitals + TS + custom date rules) |
| `typecheck`               | `next typegen && tsc --noEmit`                         |
| `format` / `format:check` | Prettier                                               |
| `test`                    | Vitest `unit` project (offline)                        |
| `test:db`                 | Vitest `db` project (live dev Supabase)                |
| `test:e2e`                | Playwright (builds and starts production)              |
| `db:push`                 | `supabase db push` to the linked project               |
| `db:types`                | Regenerates `src/types/database.ts`                    |

📄 Definition of done: `format:check`, `lint`, `typecheck`, `test` and `build`; plus `test:db` after schema changes and `test:e2e` after user-flow changes.

### 12.2 Testing infrastructure ✅

| Suite | Config                                                   | Count (approx.)       | Notes                                                                                                                                                      |
| ----- | -------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit  | [vitest.config.mts](../vitest.config.mts) project `unit` | ~234 tests / 28 files | Node env, `TZ=Pacific/Chatham`                                                                                                                             |
| DB    | project `db`, setup `tests/load-env.ts`                  | ~114 tests / 18 files | Real dev project. 7-minute timeouts to wait out the sign-in rate limit. Every table has an RLS test proving user B can't access user A's rows              |
| E2E   | [playwright.config.ts](../playwright.config.ts)          | ~59 tests / 27 specs  | `desktop` (Desktop Chrome) and `mobile` (Pixel 7) projects. `webServer` runs `npm run build && npm run start`. `E2E_PORT` lets it run beside `npm run dev` |

Helpers in [tests/support/supabase.ts](../tests/support/supabase.ts):

- `adminClient()`: secret key, for seeding and polling.
- `anonClient()`.
- `createTestUser({ welcomed? })` and `deleteTestUser()`.
- `signedInClient()`: reuses one session per user and waits out rate limits.

📄 Testing lessons recorded in CLAUDE.md:

- Prefer `getByRole`: Cache Components keeps visited pages hidden in the DOM, and other selectors can match those copies.
- Wait for the new page's heading before filling fields.
- In a bulk insert, every row needs the same keys (PostgREST sends missing ones as `null`, not the default).

### 12.3 Environments 📄 / ✅

|                  | Dev                                     | Prod                                                                           |
| ---------------- | --------------------------------------- | ------------------------------------------------------------------------------ |
| Supabase project | `daybloom-dev` (`dltckblhqkhdxbfeuflx`) | `daybloom-prod` (`qgzofjctcvtkpxwvzspc`)                                       |
| Region           | Mumbai                                  | Mumbai                                                                         |
| App              | `localhost:3000`                        | Vercel `bom1` ([vercel.json](../vercel.json))                                  |
| Auth config      | `supabase/config.toml` → `config push`  | Dashboard, or a temporary config copy (never `config push` with the repo file) |
| CLI link         | Default                                 | Linked only temporarily for migrations, then relinked to dev                   |

✅ Environment variables ([.env.example](../.env.example)):

- **Vercel (public):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.
- **Local only:** `SUPABASE_SECRET_KEY` (tests), `SUPABASE_DB_PASSWORD` (CLI).
- **Edge Function secrets:** `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `REMINDERS_SECRET`, `SERVICE_KEY`.
- `src/lib/env.ts` throws at startup if a public variable is missing.

### 12.4 Deployment flow 📄 ([docs/deployment.md](deployment.md))

```mermaid
flowchart LR
  Dev["Local dev<br/>npm run dev (dev Supabase)"] --> Checks["format:check, lint, typecheck,<br/>test, build (+ test:db, test:e2e)"]
  Checks --> Git["git push main (user approves)"]
  Git --> Vercel["Vercel auto-build + deploy"]
  Mig["New migration"] --> DevDB["db push → dev<br/>advisors, db:types"]
  DevDB --> ProdDB["link prod → db push → advisors → relink dev<br/>(user approves)"]
  EFd["Edge Function change"] --> EFdep["functions deploy --no-verify-jwt<br/>per project"]
```

📄 Network note: direct Postgres connections from the dev machine sometimes time out (the DB host is IPv6-only). Migrations were then applied with `supabase db query --linked --file`, inserting into `supabase_migrations.schema_migrations` in the same transaction.

✅ There is **no CI** in the repo (no `.github/`).

---

## 13. Known limitations and open questions

These describe the **current state**. Ideas for fixing them are in section 14.

| #   | Observation                                                                                                                                              | Status             | Evidence                                                                                                      |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------- |
| L1  | No CI pipeline; quality gates run only on the developer's machine                                                                                        | ✅                 | No `.github/` folder                                                                                          |
| L2  | DB and E2E tests depend on the shared live dev project, network and auth rate limits; no local Docker stack                                              | ✅ / 📄            | `vitest.config.mts` (`db` timeouts), `playwright.config.ts` (`loadEnvFile`)                                   |
| L3  | Offline replay drops an item on **any** returned `error`, including a temporary database error, not only a real refusal                                  | ✅                 | `replayOutboxItem`: `result.error ? "refused" : "saved"`; `setTaskDone` returns `SAVE_ERROR` for any DB error |
| L4  | If the session has expired while offline, replay calls `getCurrentUser()`, which redirects. How the client loop handles that redirect hasn't been traced | ❓                 | `outbox-sync.tsx` catches throws and keeps the item                                                           |
| L5  | Only 3 change types work offline; other forms need a connection                                                                                          | ✅                 | `OutboxChange` union                                                                                          |
| L6  | No `script-src` in the CSP (a deliberate trade-off for static shells)                                                                                    | ✅                 | `next.config.ts` comment                                                                                      |
| L7  | Prod auth settings aren't version-controlled (dashboard or temporary config)                                                                             | 📄                 | `docs/deployment.md` §1.3                                                                                     |
| L8  | Prod migrations were applied with `db query` instead of `db push`; prod migration history hasn't been checked against the repo                           | 📄                 | `CLAUDE.md`                                                                                                   |
| L9  | The Edge Function pins `supabase-js@2.58.0`; the app uses 2.117.3                                                                                        | ✅                 | `send-reminders/index.ts` imports                                                                             |
| L10 | The Node version isn't pinned (`engines` missing)                                                                                                        | ✅                 | `package.json`                                                                                                |
| L11 | `shadcn` (a CLI) is a runtime dependency but isn't imported in `src`                                                                                     | ✅                 | `package.json`, grep                                                                                          |
| L12 | `cn` 0.4.0 is a young library that all UI class merging depends on                                                                                       | ✅                 | `src/lib/utils.ts`                                                                                            |
| L13 | README is the unchanged `create-next-app` text                                                                                                           | ✅                 | `README.md`                                                                                                   |
| L14 | The feature import boundary is a convention only, not linted                                                                                             | ✅                 | `eslint.config.mjs` has no such rule                                                                          |
| L15 | `private.close_days_for_everyone()` loops over every profile hourly in one call; cost grows with the number of users                                     | ✅ code, ❓ impact | `days.sql`                                                                                                    |
| L16 | Today issues many parallel queries plus two RPCs (`ensure_repeating_tasks`, `close_past_days`) on every load; latency hasn't been measured               | ❓                 | `today/page.tsx`                                                                                              |
| L17 | Custom SMTP (Resend) isn't set up; Supabase's built-in email sends only a few messages an hour                                                           | 📄                 | `docs/deployment.md` §2                                                                                       |
| L18 | Leaked-password protection is off (paid plan)                                                                                                            | 📄                 | Advisors                                                                                                      |
| L19 | A shared device gets the reminders of whichever account subscribed it last                                                                               | 📄                 | `claim_due_reminders` (latest `subscribed_at` per endpoint)                                                   |
| L20 | Weeks always start on Monday; there's no user setting                                                                                                    | 📄                 | `startOfWeek`                                                                                                 |
| L21 | Exchange rates aren't supported; totals in other currencies are never converted (deliberate)                                                             | ✅                 | `otherCurrencyTotals`                                                                                         |
| L22 | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` still needs adding in Vercel, then a redeploy                                                                             | 📄                 | `CLAUDE.md`                                                                                                   |
| L23 | Google Calendar sync is postponed (needs OAuth credentials)                                                                                              | 📄                 | `CLAUDE.md`                                                                                                   |

---

## 14. Proposed improvements (not implemented)

> 💡 **None of this exists in the codebase.** These are options to discuss, not decisions.
> Each one links to the limitation it addresses.

### Reliability and quality

| Idea                                                                                                                        | Addresses | Notes / trade-offs                                                                             |
| --------------------------------------------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------- |
| 💡 GitHub Actions running `format:check`, `lint`, `typecheck`, `test`, `build` on every push and PR                         | L1        | Cheap and offline. DB and E2E tests need secrets and a dedicated Supabase project or branch    |
| 💡 A local Supabase stack (Docker) or Supabase branching for DB and E2E tests                                               | L2        | Removes the dependency on shared state and rate limits; costs setup time and machine resources |
| 💡 Separate "refused" (validation / RLS / constraint) from "temporary failure" in replay results, and retry the second kind | L3        | Needs actions to return an error category                                                      |
| 💡 Trace and test session expiry during offline replay                                                                      | L4        | An E2E case with an expired session                                                            |
| 💡 Pin Node with `engines` + `.nvmrc`; move `shadcn` to devDependencies; align the Edge Function's `supabase-js` version    | L9–L11    | Small hygiene changes                                                                          |
| 💡 An ESLint `no-restricted-imports` rule for the feature boundary (only `@/features/*/queries`)                            | L14       | Turns the convention into a check                                                              |
| 💡 Script to compare prod `schema_migrations` with `supabase/migrations/`                                                   | L8        | Read-only check before each prod push                                                          |

### Security

| Idea                                                                                                                               | Addresses | Notes / trade-offs                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------- |
| 💡 Nonce-based `script-src` (or hashes for the one inline theme script)                                                            | L6        | Nonces make pages dynamic; a hash for `THEME_SCRIPT` might give most of the benefit without that cost. Needs research |
| 💡 Version prod auth settings (a separate `config.prod.toml` template, never pushed blindly)                                       | L7        | Reduces drift; risk of accidentally pushing localhost URLs                                                            |
| 💡 Custom SMTP + `token_hash` templates (already in `supabase/templates/`), then PKCE-free server verification via `/auth/confirm` | L17       | Needs a verified domain                                                                                               |
| 💡 Leaked-password protection                                                                                                      | L18       | Paid plan                                                                                                             |

### Scalability and performance

| Idea                                                                                           | Addresses | Notes / trade-offs                        |
| ---------------------------------------------------------------------------------------------- | --------- | ----------------------------------------- |
| 💡 Batch `close_days_for_everyone()` by timezone (only users whose local midnight just passed) | L15       | Less work per run; more complex SQL       |
| 💡 Measure Today's server time (tracing) before optimising; maybe merge reads into one RPC     | L16       | Only worth it with data                   |
| 💡 Rate limiting on Server Actions and `/export`                                               | —         | Supabase limits auth, but not app actions |

### Product

| Idea                                                                                          | Addresses | Notes                                                  |
| --------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------ |
| 💡 More offline change types (journal drafts, workouts) using the same safe-to-replay pattern | L5        | Each needs a device-chosen id or a state-setting write |
| 💡 Week-start setting                                                                         | L20       | Touches `lib/dates` and many tests                     |
| 💡 Google Calendar sync                                                                       | L23       | Postponed by choice                                    |
| 💡 A real README (setup, architecture link, commands)                                         | L13       | Points to this document                                |

---

## 15. Interview talking points

Short, defensible explanations of the main decisions (all describe **existing** code).

1. **"Authorization lives in the database."** RLS on every table, column-level grants, composite foreign keys and triggers. The Next.js layer is a convenience; a bug in a Server Action can't leak another user's data. Proven by an RLS test per table (user B can't read user A's rows).
2. **"Business rules belong to the data, not the client."** Triggers stamp `completed_at`, `achieved_at` and focus times with the database clock, so clients can't backdate them, and any future client gets the same rules.
3. **"Time zones are a domain problem."** Moments are `timestamptz`; days are `date`. One module owns all conversions, it never reads the clock, and unit tests run in Chatham time (UTC+12:45 with DST) to catch mistakes. A date library was removed after it gave wrong day boundaries around DST.
4. **"Lazy, idempotent background work."** Days close when the user opens the app _and_ hourly by cron. The same function is safe to run any number of times. Snapshots are frozen, so history never changes.
5. **"Exactly-once-ish notifications."** `claim_due_reminders()` marks reminders as sent _before_ the push goes out (claim-then-send). Duplicates are impossible; a rare lost push is the accepted trade-off. Secrets stay in Supabase, and the cron → Edge Function call is protected by a constant-time secret check.
6. **"Offline writes that are safe to replay."** Only changes that can be replayed safely are queued: device-chosen UUIDs plus upsert-ignore, and "set state" instead of "toggle". The queue is per account, ordered, deduplicated by target, and retried on `online`, on a timer and on load.
7. **"Static shells with streamed personal data."** Cache Components prerenders the app shell; anything that needs the session streams in through Suspense. This is why no layout awaits the session, and why the CSP has no script nonces.
8. **"Money is integers."** `bigint` minor units, string-arithmetic parsing, per-currency totals, and no FX conversion (free sources don't cover every currency, for example LKR).
9. **"Defense in depth for auth."** Proxy redirect → `getClaims()` (verified JWT, never `getSession()`) → RLS. `safeNextPath` blocks open redirects. Email links use the implicit flow so they work across devices, and the tokens are stripped from browser history immediately.
10. **"Humane product rules encoded in code."** No auto-postponing, a gentle warning after 2 moves, "Let it go" instead of delete, and a garden that never wilts.

---

## 16. Function and file index

✅ Exported functions per module (from the code at the snapshot date).

**lib**

| File                      | Exports                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/auth/session.ts`     | `getCurrentUser`                                                                                                                                                                                                                                                                                                                                              |
| `lib/auth/routes.ts`      | `HOME_PATH`, `LOGIN_PATH`, `isGuestOnlyPath`, `isPublicPath`, `safeNextPath`                                                                                                                                                                                                                                                                                  |
| `lib/supabase/*`          | `createClient` (server and browser), `updateSession`, `createEmailLinkClient`                                                                                                                                                                                                                                                                                 |
| `lib/dates/local-date.ts` | `isLocalDate`, `localDateSchema`, `toLocalDate`, `todayIn`, `startOfLocalDay`, `isLocalTime`, `localTimeSchema`, `localDateTimeToInstant`, `toLocalTime`, `localDayRange`, `addDays`, `daysBetween`, `compareLocalDates`, `isBeforeDay`, `dayOfMonth`, `dayOfWeek`, `startOfWeek`, `startOfMonth`, `addMonths`, `isSameMonth`, `monthGrid`, `formatLocalDate` |
| `lib/dates/timezone.ts`   | `DEFAULT_TIMEZONE`, `isValidTimeZone`, `listTimeZones`, `formatLongDate`, `localHour`                                                                                                                                                                                                                                                                         |
| `lib/money.ts`            | `MAX_MINOR`, `isCurrencyCode`, `listCurrencies`, `currencyName`, `currencyDigits`, `suggestCurrency`, `parseAmount`, `minorToInput`, `formatMoney`                                                                                                                                                                                                            |
| `lib/outbox.ts`           | `enqueue`, `pendingTaskDone`, `pendingCheckIns`, `setOutboxUser`, `outboxItems`, `subscribeOutbox`, `queueChange`, `removeQueued`, `isOffline`                                                                                                                                                                                                                |
| `lib/modules.ts`          | `MODULES`, `MODULE_KEYS`, `isModuleKey`, `isHiddenHref`                                                                                                                                                                                                                                                                                                       |

**Queries (public read API per feature)**

| Feature       | Functions                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| achievements  | `getAchievements`                                                                                                               |
| calendar      | `getEvents`, `getEvent`                                                                                                         |
| days          | `ensurePastDaysClosed`, `getDay`, `getHistory`                                                                                  |
| export        | `getFullExport`, `getDatasetRows`                                                                                               |
| finance       | `getFinanceSettings`, `getCategories`, `getMonthTransactions`, `getTransaction`, `getBudgetRows`                                |
| focus         | `getFocusOverview`, `getLastFocusDay`                                                                                           |
| garden        | `getGarden`, `getMonthReport`                                                                                                   |
| goals         | `getGoals`, `getGoal`                                                                                                           |
| habits        | `getHabits`, `getHabit`                                                                                                         |
| journal       | `getEntries`, `getEntry`, `getEntriesOn`, `getTodayEntries`                                                                     |
| languages     | `getLanguagesOverview`, `getLanguage`                                                                                           |
| notifications | `getNotifications`                                                                                                              |
| profile       | `getProfile`                                                                                                                    |
| reminders     | `getReminders`                                                                                                                  |
| tasks         | `getUserToday`, `ensureRepeatingTasks`, `getSeriesList`, `getSeries`, `getTodayTasks`, `getTasks`, `getTask`, `getTasksInRange` |
| workouts      | `getWorkouts`, `getWorkout`, `getWorkoutDays`                                                                                   |

**Server Actions**

| Feature         | Functions                                                                                                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| auth            | `signIn`, `signUp`, `requestPasswordReset`, `updatePassword`, `signOut`, `deleteAccount`                                                                                                        |
| tasks           | `createTask`, `createTaskWithId`, `setTaskDone`, `reorderTasks`, `updateTask`, `letGoTask`, `deleteTask`, `decideTask`; `series-actions.ts`: `createSeries`, `updateSeries`, `setSeriesStopped` |
| calendar        | `createEvent`, `updateEvent`, `deleteEvent`, `moveEventToDay`                                                                                                                                   |
| days            | `saveReview`                                                                                                                                                                                    |
| finance         | `setUpFinance`, `createTransaction`, `updateTransaction`, `deleteTransaction`, `addCategory`, `setCategoryArchived`, `setBudget`                                                                |
| habits          | `createHabit`, `updateHabit`, `setHabitArchived`, `setCheckIn`                                                                                                                                  |
| journal         | `createEntry`, `updateEntry`, `deleteEntry`                                                                                                                                                     |
| focus           | `startFocus`, `endFocus`, `deleteFocusSession`                                                                                                                                                  |
| workouts        | `createWorkout`, `updateWorkout`, `deleteWorkout`                                                                                                                                               |
| goals           | `createGoal`, `updateGoal`, `setGoalStatus`, `addMilestone`, `setMilestoneDone`, `deleteMilestone`                                                                                              |
| languages       | `createLanguage`, `updateLanguage`, `setLanguageArchived`, `logPractice`, `deletePractice`, `addWord`, `setWordLearned`, `reviewWord`, `deleteWord`                                             |
| achievements    | `markAchievementsSeen`                                                                                                                                                                          |
| notifications   | `markAllNotificationsRead`, `dismissNotification`                                                                                                                                               |
| profile         | `updateProfile`, `saveAreas`, `completeWelcome`, `skipWelcome`                                                                                                                                  |
| reminders       | `saveReminderSettings`, `savePushSubscription`, `removePushSubscription`                                                                                                                        |
| `(app)/_outbox` | `replayOutboxItem`                                                                                                                                                                              |

**Pure logic (unit-tested)**

| File                                        | Functions                                                                                                                                                                           |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| tasks/logic.ts                              | `shouldWarnAboutMoves`, `moveWarningText`, `dueLabel`, `isOverdue`                                                                                                                  |
| tasks/repeat.ts                             | `occursOn`, `nextOccurrence`, `describeRepeat`                                                                                                                                      |
| calendar/logic.ts                           | `eventInputToRow`, `eventToFormValues`, `eventOccursOn`, `eventTimeLabel`, `groupByDay`, `moveEvent`                                                                                |
| days/logic.ts                               | `canEditReview`, `moodFor`, `energyFor`, `summaryCounts`, `summaryLine`                                                                                                             |
| habits/logic.ts                             | `dayBit`, `isScheduled`, `describeSchedule`, `currentStreak`, `bestStreak`, `completionRate`, `recentDays`, `streakMilestone`                                                       |
| finance/logic.ts                            | `monthRange`, `monthKey`, `sumByKind`, `monthSummary`, `inCurrency`, `otherCurrencyTotals`, `percentChange`, `spendingByCategory`, `dailySpending`, `groupByDay`, `currencyOptions` |
| finance/budgets.ts                          | `effectiveBudgets`, `budgetStatus`, `dailyAllowance`                                                                                                                                |
| focus/logic.ts                              | `plannedEnd`, `sessionEnd`, `isActive`, `focusedSeconds`, `remainingSeconds`, `isComplete`, `dailyMinutes`, `formatClock`                                                           |
| goals/logic.ts                              | `progress`, `readyToAchieve`, `targetLabel`, `sortActiveGoals`                                                                                                                      |
| journal/logic.ts                            | `excerpt`, `entryHeading`, `wordCount`, `groupByDate`, `writingPrompt`, `containsFilter`                                                                                            |
| languages/logic.ts                          | `activityLabel`, `weekMinutes`, `dayMinutes`, `dayStreak`, `reviewIntervalDays`, `isDue`, `nextReviewLabel`, `nextReviewDay`, `reviewDeck`                                          |
| workouts/logic.ts                           | `kindLabel`, `effortLabel`, `workoutHeading`, `weekSummary`, `weekStreak`                                                                                                           |
| achievements/logic.ts                       | `buildAchievements`, `progressLabel`                                                                                                                                                |
| garden/logic.ts                             | `gardenStage`, `weekDots`, `parseMonthReport`, `reportCards`, `reportMonth`, `monthParam`, `neighbourMonths`                                                                        |
| today/logic.ts, suggestions.ts, insights.ts | `suggestNextStep`, `encouragement`, `greeting`, `buildSuggestions`, `buildInsights`                                                                                                 |
| reminders/logic.ts, notifications/logic.ts  | `inQuietHours`, `timeAgo`, `bellLabel`                                                                                                                                              |

**Migrations, in order**

| #   | File                                           | Adds                                                                                             |
| --- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1   | `20261011044240_init_profiles`                 | `profiles`, `set_updated_at`, `handle_new_user`                                                  |
| 2   | `20261011165219_tasks`                         | `tasks`, `current_local_date`, `tasks_before_write`, `reorder_tasks`                             |
| 3   | `20261014092710_events`                        | `events`                                                                                         |
| 4   | `20261014095729_days`                          | `days`, `save_day_review`, day closing, cron `daybloom-close-days`                               |
| 5   | `20261019075521_account_deletion`              | `delete_my_account`                                                                              |
| 6   | `20261019082639_finance`                       | `finance_categories`, `transactions`, `ensure_default_finance_categories`                        |
| 7   | `20261019083754_transactions_currency_default` | Currency default                                                                                 |
| 8   | `20261019105916_budgets`                       | `budgets`, `set_budget`                                                                          |
| 9   | `20261022124056_habits`                        | `habits`, `habit_logs`                                                                           |
| 10  | `20261022152255_journal`                       | `journal_entries`                                                                                |
| 11  | `20261022153547_focus_sessions`                | `focus_sessions`                                                                                 |
| 12  | `20261022155323_workouts`                      | `workouts`                                                                                       |
| 13  | `20261022211128_goals`                         | `goals`, `goal_milestones`                                                                       |
| 14  | `20261022213734_languages`                     | `languages`, `language_practice`, `language_words`                                               |
| 15  | `20261022220003_achievements`                  | `my_achievements`, `achievement_seen`                                                            |
| 16  | `20261023031113_repeating_tasks`               | `task_series`, `tasks.series_id`/`occurs_on`, `ensure_repeating_tasks`                           |
| 17  | `20261023032742_word_review_schedule`          | Leitner `box`/`due_on`, `review_word`                                                            |
| 18  | `20261023035207_reminders`                     | `reminder_settings`, `push_subscriptions`, `claim_due_reminders`, cron `daybloom-send-reminders` |
| 19  | `20261023041104_transaction_currencies`        | `profiles.currency`, per-transaction currency                                                    |
| 20  | `20261023062438_offline_task_ids`              | Client-chosen task ids                                                                           |
| 21  | `20261127023104_notification_center`           | `notifications`, pause / quiet hours / daily limit, `in_quiet_hours`                             |
| 22  | `20261127024937_more_reminders`                | Habits / review / weekly / focus reminders, goal-achieved bell trigger                           |
| 23  | `20261127051425_garden_and_report`             | `my_active_days`, `my_month_report`                                                              |
| 24  | `20261127052728_welcome_and_areas`             | `onboarded_at`, `hidden_modules`, `profiles_stamp_onboarded`                                     |
