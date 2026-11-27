import type { SupabaseClient } from "@supabase/supabase-js"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { MODULE_KEYS } from "@/lib/modules"
import type { Database } from "@/types/database"

import {
  adminClient,
  createTestUser,
  deleteTestUser,
  signedInClient,
  type TestUser,
} from "../support/supabase"

type Client = SupabaseClient<Database>

describe("welcome flow and areas (profiles)", () => {
  let alice: TestUser
  let bob: TestUser
  let asAlice: Client
  let asBob: Client

  beforeAll(async () => {
    alice = await createTestUser({}, { welcomed: false })
    bob = await createTestUser()
    ;[asAlice, asBob] = await Promise.all([
      signedInClient(alice),
      signedInClient(bob),
    ])
  })

  afterAll(async () => {
    await Promise.all([deleteTestUser(alice), deleteTestUser(bob)])
  })

  async function profile(user: TestUser) {
    const { data } = await adminClient()
      .from("profiles")
      .select("onboarded_at, hidden_modules")
      .eq("user_id", user.id)
      .single()
    return data!
  }

  it("starts new accounts unwelcomed, with every area shown", async () => {
    expect(await profile(alice)).toEqual({
      onboarded_at: null,
      hidden_modules: [],
    })
  })

  it("stamps the welcome with the database clock, once", async () => {
    const before = Date.now()
    const { error } = await asAlice
      .from("profiles")
      .update({ onboarded_at: "2000-01-01T00:00:00Z" })
      .eq("user_id", alice.id)
    expect(error).toBeNull()
    const first = (await profile(alice)).onboarded_at!
    expect(new Date(first).getTime()).toBeGreaterThan(before - 60_000)

    // Neither a new time nor null changes it.
    await asAlice
      .from("profiles")
      .update({ onboarded_at: null })
      .eq("user_id", alice.id)
    expect((await profile(alice)).onboarded_at).toBe(first)
  })

  it("accepts exactly the app's areas", async () => {
    const all = await asAlice
      .from("profiles")
      .update({ hidden_modules: [...MODULE_KEYS] })
      .eq("user_id", alice.id)
    expect(all.error).toBeNull()
    const unknown = await asAlice
      .from("profiles")
      .update({ hidden_modules: ["tasks"] })
      .eq("user_id", alice.id)
    expect(unknown.error?.code).toBe("23514")
  })

  it("doesn't let anyone change someone else's areas", async () => {
    const { data } = await asBob
      .from("profiles")
      .update({ hidden_modules: [] })
      .eq("user_id", alice.id)
      .select()
    expect(data).toEqual([])
    expect((await profile(alice)).hidden_modules).toEqual([...MODULE_KEYS])
  })
})
