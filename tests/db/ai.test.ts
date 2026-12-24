import type { SupabaseClient } from "@supabase/supabase-js"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { AI_DAILY_LIMIT } from "@/features/assistant/logic"
import { todayIn } from "@/lib/dates/local-date"
import type { Database } from "@/types/database"

import {
  adminClient,
  createTestUser,
  deleteTestUser,
  signedInClient,
  type TestUser,
} from "../support/supabase"

type Client = SupabaseClient<Database>
const TZ = "Pacific/Kiritimati" // UTC+14: the day differs from UTC's

describe("AI helpers: opt-in and daily limit", () => {
  let alice: TestUser
  let bob: TestUser
  let asAlice: Client
  let asBob: Client

  beforeAll(async () => {
    alice = await createTestUser({ timezone: TZ })
    bob = await createTestUser({ timezone: TZ })
    ;[asAlice, asBob] = await Promise.all([
      signedInClient(alice),
      signedInClient(bob),
    ])
  })

  afterAll(async () => {
    await Promise.all([deleteTestUser(alice), deleteTestUser(bob)])
  })

  it("keeps the limit in sync with the app", async () => {
    const { data } = await asAlice.rpc("ai_daily_limit")
    expect(data).toBe(AI_DAILY_LIMIT)
  })

  it("refuses requests while AI helpers are off (the default)", async () => {
    const { error } = await asAlice
      .from("ai_requests")
      .insert({ kind: "quick_add" })
    expect(error?.hint).toBe("ai_disabled")
  })

  it("records a request on the person's own local day", async () => {
    const on = await asAlice
      .from("profiles")
      .update({ ai_enabled: true })
      .eq("user_id", alice.id)
    expect(on.error).toBeNull()
    const { data, error } = await asAlice
      .from("ai_requests")
      .insert({ kind: "quick_add" })
      .select("kind, local_date")
      .single()
    expect(error).toBeNull()
    expect(data).toEqual({
      kind: "quick_add",
      local_date: todayIn(TZ, new Date()),
    })
  })

  it("never lets a person change or delete their requests", async () => {
    const del = await asAlice
      .from("ai_requests")
      .delete()
      .eq("user_id", alice.id)
      .select()
    expect(del.error ?? del.data).toBeTruthy()
    expect(del.data ?? []).toEqual([])
    const { count } = await adminClient()
      .from("ai_requests")
      .select("id", { count: "exact", head: true })
      .eq("user_id", alice.id)
    expect(count).toBe(1)
  })

  it("stops at the daily limit", async () => {
    const seed = await adminClient()
      .from("ai_requests")
      .insert(
        Array.from({ length: AI_DAILY_LIMIT - 1 }, () => ({
          user_id: alice.id,
          kind: "quick_add",
        })),
      )
    expect(seed.error).toBeNull()
    const { error } = await asAlice
      .from("ai_requests")
      .insert({ kind: "coach" })
    expect(error?.hint).toBe("ai_limit")
  })

  it("keeps each person's requests private", async () => {
    const { data } = await asBob
      .from("ai_requests")
      .select("id")
      .eq("user_id", alice.id)
    expect(data).toEqual([])
    const forged = await asBob
      .from("ai_requests")
      .insert({ kind: "quick_add", user_id: alice.id } as never)
    expect(forged.error).not.toBeNull()
  })
})

describe("month reflections", () => {
  let alice: TestUser
  let bob: TestUser
  let asAlice: Client
  let asBob: Client
  const month = `${todayIn(TZ, new Date()).slice(0, 7)}-01`

  beforeAll(async () => {
    alice = await createTestUser({ timezone: TZ })
    bob = await createTestUser({ timezone: TZ })
    ;[asAlice, asBob] = await Promise.all([
      signedInClient(alice),
      signedInClient(bob),
    ])
  })

  afterAll(async () => {
    await Promise.all([deleteTestUser(alice), deleteTestUser(bob)])
  })

  it("keeps one reflection per month, rewritten in place", async () => {
    for (const reflection of ["First try.", "Second try."]) {
      const { error } = await asAlice
        .from("month_reflections")
        .upsert(
          { month, reflection, suggestion: null },
          { onConflict: "user_id,month" },
        )
      expect(error).toBeNull()
    }
    const { data } = await asAlice
      .from("month_reflections")
      .select("month, reflection, written_at")
    expect(data).toHaveLength(1)
    expect(data![0]).toMatchObject({ month, reflection: "Second try." })
  })

  it("refuses future months and days that aren't the 1st", async () => {
    const next = new Date(`${month}T00:00:00Z`)
    next.setUTCMonth(next.getUTCMonth() + 1)
    const future = await asAlice.from("month_reflections").insert({
      month: next.toISOString().slice(0, 10), // eslint-disable-line no-restricted-syntax -- a UTC calendar month, not "today"
      reflection: "Too early.",
    })
    expect(future.error).not.toBeNull()
    const midMonth = await asAlice
      .from("month_reflections")
      .insert({ month: month.replace(/01$/, "15"), reflection: "Mid." })
    expect(midMonth.error).not.toBeNull()
  })

  it("keeps each person's reflections private", async () => {
    const { data } = await asBob.from("month_reflections").select("id")
    expect(data).toEqual([])
    const removed = await asBob
      .from("month_reflections")
      .delete()
      .eq("user_id", alice.id)
      .select()
    expect(removed.data ?? []).toEqual([])
    const { count } = await adminClient()
      .from("month_reflections")
      .select("id", { count: "exact", head: true })
      .eq("user_id", alice.id)
    expect(count).toBe(1)
  })

  it("lets a person remove their own", async () => {
    const { error } = await asAlice
      .from("month_reflections")
      .delete()
      .eq("month", month)
    expect(error).toBeNull()
    const { data } = await asAlice.from("month_reflections").select("id")
    expect(data).toEqual([])
  })
})
