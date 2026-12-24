import { expect, test } from "@playwright/test"

import { todayIn } from "@/lib/dates/local-date"

import {
  adminClient,
  createTestUser,
  deleteTestUser,
  type TestUser,
} from "../support/supabase"
import { logIn } from "./helpers"

// The app talks to tests/support/fake-anthropic.mjs here, never the real API.
let user: TestUser

test.beforeEach(async ({ page }) => {
  user = await createTestUser({ display_name: "Ama", timezone: "Asia/Colombo" })
  await page.goto("/login")
  await logIn(page, user.email, user.password)
  await expect(page).toHaveURL(/\/today$/)
})

test.afterEach(async () => {
  await deleteTestUser(user)
})

test("turning on AI helpers and adding a task from a note", async ({
  page,
}) => {
  const card = page.getByRole("region", { name: "Tell DayBloom" })
  // Off by default: nothing on Today.
  // Today is the heaviest page; its first load can be slow under parallel runs.
  await expect(page.getByRole("heading", { name: "Today's plan" })).toBeVisible(
    { timeout: 30_000 },
  )
  await expect(card).toHaveCount(0)

  await page.goto("/settings")
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible()
  await page.getByRole("checkbox", { name: /Turn on AI helpers/ }).check()
  await page.getByRole("button", { name: "Save AI settings" }).click()
  await expect(page.getByText("AI helpers are on.")).toBeVisible()

  await page.goto("/today")
  const box = card.getByRole("textbox", { name: "What would you like to add?" })
  await expect(box).toBeVisible()

  // Unclear notes get a question back, and nothing is added.
  await box.fill("hmm, the thing")
  await card.getByRole("button", { name: "Understand" }).click()
  await expect(card.getByRole("alert")).toHaveText(
    "Is that a task, a payment or a workout?",
  )

  await box.fill("remind me to call the bank")
  await card.getByRole("button", { name: "Understand" }).click()
  const check = card.getByRole("group", { name: "Check before adding" })
  await expect(check).toContainText("Task: “Call the bank”, due today")
  await check.getByRole("button", { name: "Add it" }).click()
  await expect(card.getByText(/^Added\./)).toBeVisible()

  await expect(
    page
      .getByRole("list", { name: "Today" })
      .filter({ visible: true })
      .getByText("Call the bank"),
  ).toBeVisible()

  // Both requests were counted against the daily limit.
  const { count } = await adminClient()
    .from("ai_requests")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
  expect(count).toBe(2)
})

test("a proposal can be turned down without adding anything", async ({
  page,
}) => {
  await adminClient()
    .from("profiles")
    .update({ ai_enabled: true })
    .eq("user_id", user.id)
  await page.reload()
  const card = page.getByRole("region", { name: "Tell DayBloom" })
  await card
    .getByRole("textbox", { name: "What would you like to add?" })
    .fill("went for a walk")
  await card.getByRole("button", { name: "Understand" }).click()
  const check = card.getByRole("group", { name: "Check before adding" })
  await expect(check).toContainText("Workout: walk · 25 min · today")
  await check.getByRole("button", { name: "Not quite" }).click()
  await expect(check).toHaveCount(0)

  const { count } = await adminClient()
    .from("workouts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
  expect(count).toBe(0)
})

test("the language coach corrects an entry and adds a word", async ({
  page,
}) => {
  const admin = adminClient()
  const { error: profileError } = await admin
    .from("profiles")
    .update({ ai_enabled: true })
    .eq("user_id", user.id)
  const { data: language, error } = await admin
    .from("languages")
    .insert({ user_id: user.id, name: "Spanish" })
    .select("id")
    .single()
  expect(profileError ?? error).toBeNull()

  await page.goto("/journal/new")
  await expect(page.getByRole("heading", { name: "New entry" })).toBeVisible()
  const entry = page.getByRole("textbox", { name: "Entry" })
  const coach = page.getByRole("region", { name: "Language coach" })

  // English text: the coach invites Spanish instead of correcting.
  await entry.fill("I am tired today.")
  await coach.getByRole("button", { name: "Check my Spanish" }).click()
  await expect(coach).toContainText("Try writing a few sentences in Spanish!")

  await entry.fill("Yo soy cansado hoy.")
  await coach.getByRole("button", { name: "Check my Spanish" }).click()
  await expect(
    coach.getByRole("list", { name: "Suggested changes" }),
  ).toContainText("Use estar for how you feel right now.")
  await coach.getByRole("button", { name: "Use corrected text" }).click()
  await expect(entry).toHaveValue("Estoy cansado hoy.")

  await coach.getByRole("button", { name: "Add agotado to vocabulary" }).click()
  await expect(
    coach.getByRole("button", { name: "agotado added" }),
  ).toBeDisabled()

  await page.getByRole("button", { name: "Save entry" }).click()
  await expect(page.getByRole("article")).toContainText("Estoy cansado hoy.")

  const { data: words } = await admin
    .from("language_words")
    .select("term, meaning")
    .eq("language_id", language!.id)
  expect(words).toEqual([{ term: "agotado", meaning: "exhausted" }])
})

test("plan my day suggests an order and can use it", async ({ page }) => {
  const admin = adminClient()
  const today = todayIn("Asia/Colombo", new Date())
  await admin
    .from("profiles")
    .update({ ai_enabled: true })
    .eq("user_id", user.id)
  const { error } = await admin.from("tasks").insert([
    {
      user_id: user.id,
      title: "Write the report",
      due_date: today,
      position: 1,
    },
    { user_id: user.id, title: "Buy milk", due_date: today, position: 2 },
  ])
  expect(error).toBeNull()

  await page.reload()
  await page.getByRole("button", { name: "Plan my day" }).click()
  const suggestion = page.getByRole("group", { name: "Suggested order" })
  await expect(suggestion).toContainText("A steady day with room to breathe.")
  await expect(suggestion.getByRole("listitem")).toHaveText([
    /^Buy milk/,
    /^Write the report/,
  ])
  await expect(suggestion.getByRole("listitem").first()).toContainText(
    "Get this one out of the way first.",
  )
  await suggestion.getByRole("button", { name: "Use this order" }).click()
  await expect(page.getByText("Your plan is in this order now.")).toBeVisible()

  const { data } = await admin
    .from("tasks")
    .select("title")
    .eq("user_id", user.id)
    .order("position")
  expect(data?.map((t) => t.title)).toEqual(["Buy milk", "Write the report"])
  // Still both due today: planning never moves a task to another day.
  const { count } = await admin
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("due_date", today)
  expect(count).toBe(2)
})

test("the Bloom report gets a saved monthly reflection", async ({ page }) => {
  const admin = adminClient()
  const today = todayIn("Asia/Colombo", new Date())
  await admin
    .from("profiles")
    .update({ ai_enabled: true })
    .eq("user_id", user.id)
  const { error } = await admin
    .from("journal_entries")
    .insert({ user_id: user.id, body: "A good day.", local_date: today })
  expect(error).toBeNull()

  await page.goto("/report")
  await expect(
    page.getByRole("heading", { name: "Bloom report" }),
  ).toBeVisible()
  const card = page.getByRole("region", { name: "Your month, in words" })
  await card.getByRole("button", { name: "Write my reflection" }).click()
  await expect(card).toContainText("You showed up on 1 days this month.")
  await expect(card).toContainText("Keep the small wins coming.")

  // Saved: still there after a reload, and it can be removed.
  await page.reload()
  await expect(card).toContainText("You showed up on 1 days this month.")
  await card.getByRole("button", { name: "Remove" }).click()
  await expect(
    card.getByRole("button", { name: "Write my reflection" }),
  ).toBeVisible()
  const { count } = await admin
    .from("month_reflections")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
  expect(count).toBe(0)
})
