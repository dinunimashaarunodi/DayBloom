import type { SupabaseClient } from "@supabase/supabase-js"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { inQuietHours } from "@/features/reminders/logic"
import { dayOfWeek } from "@/lib/dates/local-date"
import { toLocalTime, todayIn, type LocalDate } from "@/lib/dates/local-date"
import type { Database } from "@/types/database"

import {
  adminClient,
  anonClient,
  createTestUser,
  deleteTestUser,
  signedInClient,
  type TestUser,
} from "../support/supabase"

type Client = SupabaseClient<Database>

/**
 * A timezone where it's currently between 03:00 and 21:00, so "a few minutes
 * ago" and "three hours ago" are both on today's local date.
 */
function daytimeZone(): string {
  const zones = [
    "Asia/Colombo",
    "Europe/London",
    "America/New_York",
    "Pacific/Auckland",
    "Asia/Tokyo",
  ]
  return zones.find((tz) => {
    const hour = Number(toLocalTime(new Date(), tz).slice(0, 2))
    return hour >= 3 && hour < 21
  })!
}

/** Local "HH:MM" for `minutes` ago in `tz`. */
function minutesAgo(minutes: number, tz: string): string {
  return toLocalTime(new Date(Date.now() - minutes * 60_000), tz)
}

const endpoint = (name: string) =>
  `https://push.example.com/${name}-${Date.now()}`

describe("reminders", () => {
  const TZ = daytimeZone()
  let alice: TestUser
  let bob: TestUser
  let asAlice: Client
  let asBob: Client
  let today: LocalDate

  beforeAll(async () => {
    alice = await createTestUser({ timezone: TZ })
    bob = await createTestUser({ timezone: TZ })
    ;[asAlice, asBob] = await Promise.all([
      signedInClient(alice),
      signedInClient(bob),
    ])
    today = todayIn(TZ, new Date())
  })

  afterAll(async () => {
    await Promise.all([deleteTestUser(alice), deleteTestUser(bob)])
  })

  /** Claims due reminders (as the Edge Function does) for these users only. */
  async function claim(...users: TestUser[]) {
    const { data, error } = await adminClient().rpc("claim_due_reminders")
    if (error) throw error
    const ids = users.map((u) => u.id)
    return data.filter((row) => ids.includes(row.user_id))
  }

  async function subscribe(client: Client, url: string) {
    const { error } = await client
      .from("push_subscriptions")
      .insert({ endpoint: url, p256dh: "key", auth: "secret" })
    if (error) throw error
  }

  it("sends a due morning reminder once, with today's task count", async () => {
    await subscribe(asAlice, endpoint("alice"))
    const { error } = await asAlice.from("reminder_settings").insert({
      morning_enabled: true,
      morning_time: minutesAgo(10, TZ),
    })
    expect(error).toBeNull()
    await adminClient()
      .from("tasks")
      .insert([
        { user_id: alice.id, title: "A", due_date: today, status: "todo" },
        { user_id: alice.id, title: "B", due_date: today, status: "todo" },
        { user_id: alice.id, title: "C", due_date: today, status: "done" },
      ])

    const first = await claim(alice)
    expect(first).toEqual([
      expect.objectContaining({
        kind: "morning",
        title: "Good morning",
        body: "You have 2 tasks planned today.",
        url: "/today",
      }),
    ])
    // Claimed: the next run (5 minutes later) doesn't send it again.
    expect(await claim(alice)).toEqual([])
  })

  it("skips reminders more than two hours late, and disabled ones", async () => {
    const carol = await createTestUser({ timezone: TZ })
    try {
      const asCarol = await signedInClient(carol)
      await subscribe(asCarol, endpoint("carol"))
      await asCarol.from("reminder_settings").insert({
        morning_enabled: true,
        morning_time: minutesAgo(150, TZ),
        evening_enabled: false,
        evening_time: minutesAgo(5, TZ),
      })
      expect(await claim(carol)).toEqual([])
    } finally {
      await deleteTestUser(carol)
    }
  })

  it("only invites a reflection when the day isn't reflected on yet", async () => {
    await subscribe(asBob, endpoint("bob"))
    await asBob.from("reminder_settings").insert({
      evening_enabled: true,
      evening_time: minutesAgo(5, TZ),
    })
    await asBob.rpc("save_day_review", {
      p_date: today,
      p_mood: 4,
      p_energy: 3,
      p_wins: "A good walk",
      p_reflection: "",
    })
    expect(await claim(bob)).toEqual([])
  })

  it("sends a shared device's reminders to whoever subscribed it last", async () => {
    const dave = await createTestUser({ timezone: TZ })
    const erin = await createTestUser({ timezone: TZ })
    try {
      const [asDave, asErin] = await Promise.all([
        signedInClient(dave),
        signedInClient(erin),
      ])
      const shared = endpoint("shared")
      for (const client of [asDave, asErin]) {
        await subscribe(client, shared)
        await client.from("reminder_settings").insert({
          morning_enabled: true,
          morning_time: minutesAgo(3, TZ),
        })
      }
      const rows = await claim(dave, erin)
      expect(rows.map((r) => r.user_id)).toEqual([erin.id])
    } finally {
      await Promise.all([deleteTestUser(dave), deleteTestUser(erin)])
    }
  })

  it("keeps settings and devices private and server-controlled", async () => {
    const { data: settings } = await asBob
      .from("reminder_settings")
      .select("*")
      .eq("user_id", alice.id)
    expect(settings).toEqual([])
    const { data: devices } = await asBob
      .from("push_subscriptions")
      .select("*")
      .eq("user_id", alice.id)
    expect(devices).toEqual([])

    // Only the server marks reminders as sent.
    const forged = await asAlice
      .from("reminder_settings")
      .update({ last_morning_on: null } as never)
      .eq("user_id", alice.id)
    expect(forged.error).not.toBeNull()

    // Signed-in users and visitors can't claim (or read) anyone's reminders.
    expect((await asAlice.rpc("claim_due_reminders")).error).not.toBeNull()
    expect((await anonClient().rpc("claim_due_reminders")).error).not.toBeNull()
    for (const table of ["reminder_settings", "push_subscriptions"] as const) {
      const anon = await anonClient().from(table).select("*")
      expect(anon.error !== null || anon.data?.length === 0).toBe(true)
    }

    // Only https endpoints.
    const bad = await asAlice
      .from("push_subscriptions")
      .insert({ endpoint: "http://insecure.example", p256dh: "k", auth: "a" })
    expect(bad.error).not.toBeNull()
  })

  /** A fresh user with reminder settings, cleaned up by the caller. */
  async function withUser(
    settings: Database["public"]["Tables"]["reminder_settings"]["Insert"],
    push = false,
  ) {
    const u = await createTestUser({ timezone: TZ })
    const client = await signedInClient(u)
    if (push) await subscribe(client, endpoint("u"))
    const { error } = await client.from("reminder_settings").insert(settings)
    if (error) throw error
    return { u, client }
  }

  const inAppCount = async (u: TestUser) =>
    (
      await adminClient()
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("user_id", u.id)
    ).count

  it("keeps reminders in the app even without a push device", async () => {
    const { u, client } = await withUser({
      morning_enabled: true,
      morning_time: minutesAgo(5, TZ),
    })
    try {
      // No device: nothing to push, but it's still claimed and listed.
      expect(await claim(u)).toEqual([])
      const { data } = await client
        .from("notifications")
        .select("kind, title, url, read_at")
      expect(data).toEqual([
        {
          kind: "morning",
          title: "Good morning",
          url: "/today",
          read_at: null,
        },
      ])
      expect(await claim(u)).toEqual([])
      expect(await inAppCount(u)).toBe(1)

      // Users can mark their own as read and dismiss them, but not write them.
      const read = await client
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .not("id", "is", null)
        .select("read_at")
      expect(read.data![0]!.read_at).not.toBeNull()
      const forged = await client
        .from("notifications")
        .insert({ kind: "x", title: "Spam", body: "" } as never)
      expect(forged.error).not.toBeNull()
      const retitled = await client
        .from("notifications")
        .update({ title: "Changed" } as never)
        .not("id", "is", null)
      expect(retitled.error).not.toBeNull()
      // Nobody else can see them.
      const { data: seen } = await asBob
        .from("notifications")
        .select("id")
        .eq("user_id", u.id)
      expect(seen).toEqual([])
      await client.from("notifications").delete().not("id", "is", null)
      expect(await inAppCount(u)).toBe(0)
    } finally {
      await deleteTestUser(u)
    }
  })

  it("sends nothing while paused or during quiet hours", async () => {
    const now = minutesAgo(0, TZ)
    const paused = await withUser({
      morning_enabled: true,
      morning_time: minutesAgo(5, TZ),
      paused: true,
    })
    const quiet = await withUser({
      morning_enabled: true,
      morning_time: minutesAgo(5, TZ),
      // A quiet window around now.
      quiet_start: minutesAgo(30, TZ),
      quiet_end: toLocalTime(new Date(Date.now() + 30 * 60_000), TZ),
    })
    try {
      expect(now).toBeTruthy()
      expect(await claim(paused.u, quiet.u)).toEqual([])
      expect(await inAppCount(paused.u)).toBe(0)
      expect(await inAppCount(quiet.u)).toBe(0)
    } finally {
      await Promise.all([deleteTestUser(paused.u), deleteTestUser(quiet.u)])
    }
  })

  it("respects the daily limit, keeping the morning reminder first", async () => {
    const { u } = await withUser(
      {
        morning_enabled: true,
        morning_time: minutesAgo(10, TZ),
        evening_enabled: true,
        evening_time: minutesAgo(5, TZ),
        daily_limit: 1,
      },
      true,
    )
    try {
      const rows = await claim(u)
      expect(rows.map((r) => r.kind)).toEqual(["morning"])
      // The limit is reached for today: the evening one doesn't follow later.
      expect(await claim(u)).toEqual([])
      expect(await inAppCount(u)).toBe(1)
    } finally {
      await deleteTestUser(u)
    }
  })

  it("agrees with the app on quiet hours, including past midnight", async () => {
    const cases: [string, string | null, string | null][] = [
      ["23:30", "22:00", "07:00"],
      ["06:59", "22:00", "07:00"],
      ["07:00", "22:00", "07:00"],
      ["12:00", "22:00", "07:00"],
      ["13:00", "12:00", "14:00"],
      ["14:00", "12:00", "14:00"],
      ["09:00", null, null],
      ["09:00", "09:00", "09:00"],
    ]
    for (const [at, start, end] of cases) {
      const { data, error } = await asAlice.rpc("in_quiet_hours", {
        at,
        quiet_start: start as string,
        quiet_end: end as string,
      })
      expect(error).toBeNull()
      expect(data).toBe(inQuietHours(at, start, end))
    }
  })

  it("lists habits still open, and skips the reminder when none are", async () => {
    const { u, client } = await withUser({
      habits_enabled: true,
      habits_time: minutesAgo(5, TZ),
    })
    try {
      const add = (name: string) =>
        client.from("habits").insert({ name }).select("id").single()
      const read = (await add("Read")).data!
      await add("Stretch")
      // Checked in already: it isn't listed.
      await adminClient()
        .from("habit_logs")
        .insert({ user_id: u.id, habit_id: read.id, local_date: today })
      await claim(u)
      const { data } = await client
        .from("notifications")
        .select("kind, body, url")
      expect(data).toEqual([
        {
          kind: "habits",
          body: "1 habit left today: Stretch. You've got this.",
          url: "/habits",
        },
      ])
    } finally {
      await deleteTestUser(u)
    }

    // Nothing open: no reminder, and the daily limit isn't used up.
    const done = await withUser({
      habits_enabled: true,
      habits_time: minutesAgo(5, TZ),
      morning_enabled: true,
      morning_time: minutesAgo(5, TZ),
      daily_limit: 1,
    })
    try {
      await claim(done.u)
      const { data } = await done.client.from("notifications").select("kind")
      expect(data).toEqual([{ kind: "morning" }])
    } finally {
      await deleteTestUser(done.u)
    }
  })

  it("says when flashcards are due, and the weekly recap only on Sundays", async () => {
    const { u, client } = await withUser({
      review_enabled: true,
      review_time: minutesAgo(5, TZ),
      weekly_enabled: true,
      weekly_time: minutesAgo(5, TZ),
    })
    try {
      const { data: lang } = await client
        .from("languages")
        .insert({ name: "Spanish" })
        .select("id")
        .single()
      await client.from("language_words").insert([
        { language_id: lang!.id, term: "hola", meaning: "hello" },
        { language_id: lang!.id, term: "gato", meaning: "cat" },
      ])
      await claim(u)
      const { data } = await client
        .from("notifications")
        .select("kind, body")
        .order("kind")
      const sunday = dayOfWeek(today) === 6
      expect(data).toEqual([
        {
          kind: "review",
          body: "2 words are ready to review. A few minutes is enough.",
        },
        ...(sunday
          ? [
              {
                kind: "weekly",
                body: "A new week is a fresh start. What would you like to grow this week?",
              },
            ]
          : []),
      ])
    } finally {
      await deleteTestUser(u)
    }
  })

  it("celebrates an achieved goal in the bell", async () => {
    const { data: goal } = await asAlice
      .from("goals")
      .insert({ title: "Run a 10K" })
      .select("id")
      .single()
    await asAlice
      .from("goals")
      .update({ status: "achieved" })
      .eq("id", goal!.id)
    // Saving it again (still achieved) doesn't celebrate twice.
    await asAlice.from("goals").update({ why: "For fun" }).eq("id", goal!.id)
    const { data } = await asAlice
      .from("notifications")
      .select("kind, title, url")
      .eq("kind", "goal")
    expect(data).toEqual([
      {
        kind: "goal",
        title: "Goal achieved: Run a 10K",
        url: `/goals/${goal!.id}`,
      },
    ])
  })

  it("pushes once when a focus session runs to its end", async () => {
    const { u, client } = await withUser({}, true)
    try {
      const { error } = await client
        .from("focus_sessions")
        .insert({ planned_minutes: 1, label: "Essay" })
      expect(error).toBeNull()
      expect(await claim(u)).toEqual([]) // still running
      await new Promise((resolve) => setTimeout(resolve, 62_000))
      const rows = await claim(u)
      expect(rows).toEqual([
        expect.objectContaining({
          kind: "focus",
          title: "Focus session complete",
          body: "Essay: nice work! Take a short break.",
          url: "/focus",
        }),
      ])
      expect(await claim(u)).toEqual([])
      // Push only: it doesn't fill the bell.
      expect(await inAppCount(u)).toBe(0)
    } finally {
      await deleteTestUser(u)
    }
  }, 90_000)

  it("is removed completely when the account is deleted", async () => {
    const frank = await createTestUser({ timezone: TZ })
    try {
      const asFrank = await signedInClient(frank)
      await subscribe(asFrank, endpoint("frank"))
      await asFrank.from("reminder_settings").insert({ morning_enabled: true })
      expect((await asFrank.rpc("delete_my_account")).error).toBeNull()
      for (const table of [
        "reminder_settings",
        "push_subscriptions",
      ] as const) {
        const { count } = await adminClient()
          .from(table)
          .select("*", { count: "exact", head: true })
          .eq("user_id", frank.id)
        expect(count).toBe(0)
      }
    } finally {
      await deleteTestUser(frank)
    }
  })
})
