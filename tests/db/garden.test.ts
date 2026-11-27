import type { SupabaseClient } from "@supabase/supabase-js"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { parseMonthReport } from "@/features/garden/logic"
import {
  addDays,
  addMonths,
  startOfMonth,
  todayIn,
  type LocalDate,
} from "@/lib/dates/local-date"
import type { Database } from "@/types/database"

import {
  adminClient,
  createTestUser,
  deleteTestUser,
  signedInClient,
  type TestUser,
} from "../support/supabase"

type Client = SupabaseClient<Database>
const TZ = "Asia/Colombo"

describe("growth garden and Bloom report", () => {
  let alice: TestUser
  let bob: TestUser
  let asAlice: Client
  let asBob: Client
  const today = todayIn(TZ, new Date())
  const thisMonth = startOfMonth(today)
  const lastMonth = addMonths(thisMonth, -1)
  const last = (n: number) => addDays(lastMonth, n)

  beforeAll(async () => {
    alice = await createTestUser({ timezone: TZ })
    bob = await createTestUser({ timezone: TZ })
    ;[asAlice, asBob] = await Promise.all([
      signedInClient(alice),
      signedInClient(bob),
    ])
    const admin = adminClient()
    const id = alice.id
    const ok = (r: { error: unknown }) => expect(r.error).toBeNull()

    // This month (timestamps come from the database clock): two finished
    // tasks, one of them deleted, one open; a goal achieved; a word learned.
    ok(
      await admin.from("tasks").insert([
        { user_id: id, title: "Done", status: "done", deleted_at: null },
        {
          user_id: id,
          title: "Deleted",
          status: "done",
          deleted_at: new Date().toISOString(),
        },
        { user_id: id, title: "Open", status: "todo", deleted_at: null },
      ]),
    )
    ok(
      await admin
        .from("goals")
        .insert({ user_id: id, title: "Run a 10K", status: "achieved" }),
    )
    const { data: language, error } = await admin
      .from("languages")
      .insert({ user_id: id, name: "Spanish" })
      .select("id")
      .single()
    expect(error).toBeNull()
    ok(
      await admin.from("language_words").insert({
        user_id: id,
        language_id: language!.id,
        term: "hola",
        meaning: "hello",
        learned: true,
      }),
    )

    // Last month (calendar days).
    const { data: habits } = await admin
      .from("habits")
      .insert([
        { user_id: id, name: "Read" },
        { user_id: id, name: "Run" },
      ])
      .select("id, name")
    const read = habits!.find((h) => h.name === "Read")!.id
    const run = habits!.find((h) => h.name === "Run")!.id
    ok(
      await admin.from("habit_logs").insert([
        { user_id: id, habit_id: read, local_date: last(0) },
        { user_id: id, habit_id: read, local_date: last(1) },
        { user_id: id, habit_id: read, local_date: last(2) },
        { user_id: id, habit_id: run, local_date: last(0) },
      ]),
    )
    ok(
      await admin.from("workouts").insert([
        {
          user_id: id,
          kind: "walk",
          duration_minutes: 30,
          local_date: last(3),
        },
        {
          user_id: id,
          kind: "yoga",
          duration_minutes: 20,
          local_date: last(4),
        },
      ]),
    )
    ok(
      await admin
        .from("journal_entries")
        .insert({ user_id: id, body: "A good day", local_date: last(5) }),
    )
    const reviewed = new Date().toISOString()
    ok(
      await admin.from("days").insert([
        { user_id: id, local_date: last(1), mood: 4, reviewed_at: reviewed },
        { user_id: id, local_date: last(2), mood: 2, reviewed_at: reviewed },
      ]),
    )
    ok(
      await admin.from("language_practice").insert({
        user_id: id,
        language_id: language!.id,
        activity: "speaking",
        minutes: 15,
        local_date: last(6),
      }),
    )
  })

  afterAll(async () => {
    await Promise.all([deleteTestUser(alice), deleteTestUser(bob)])
  })

  async function report(client: Client, month: LocalDate) {
    const { data, error } = await client.rpc("my_month_report", {
      month_start: month,
    })
    expect(error).toBeNull()
    return parseMonthReport(data)
  }

  it("lists each active day once, in the caller's local days", async () => {
    const { data, error } = await asAlice.rpc("my_active_days", {
      from_day: lastMonth,
      to_day: today,
    })
    expect(error).toBeNull()
    expect(data).toEqual([
      last(0),
      last(1),
      last(2),
      last(3),
      last(4),
      last(5),
      last(6),
      today,
    ])
  })

  it("sums last month from calendar days", async () => {
    expect(await report(asAlice, lastMonth)).toEqual({
      active_days: 7,
      tasks_done: 0,
      habit_checkins: 4,
      top_habit: "Read",
      top_habit_checkins: 3,
      workouts: 2,
      workout_minutes: 50,
      focus_minutes: 0,
      journal_entries: 1,
      reflections: 2,
      average_mood: 3,
      words_learned: 0,
      practice_minutes: 15,
      goals_achieved: 0,
    })
  })

  it("counts this month's finished tasks, goals and words", async () => {
    expect(await report(asAlice, thisMonth)).toMatchObject({
      active_days: 1,
      tasks_done: 1,
      goals_achieved: 1,
      words_learned: 1,
      habit_checkins: 0,
    })
  })

  it("shows other people nothing of Alice's", async () => {
    const { data } = await asBob.rpc("my_active_days", {
      from_day: lastMonth,
      to_day: today,
    })
    expect(data).toEqual([])
    const bobs = await report(asBob, lastMonth)
    expect(bobs.active_days).toBe(0)
    expect(bobs.habit_checkins).toBe(0)
    expect(bobs.top_habit).toBeNull()
    expect((await report(asBob, thisMonth)).tasks_done).toBe(0)
  })
})
