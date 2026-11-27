import { expect, test } from "@playwright/test"

import { addDays, todayIn } from "@/lib/dates/local-date"

import {
  adminClient,
  createTestUser,
  deleteTestUser,
  type TestUser,
} from "../support/supabase"
import { logIn } from "./helpers"

const TZ = "Asia/Colombo"
let user: TestUser

test.beforeEach(async ({ page }) => {
  user = await createTestUser({ display_name: "Ama", timezone: TZ })
  const today = todayIn(TZ, new Date())
  const admin = adminClient()

  // A habit on a 6-day streak, not yet done today.
  const { data: habit } = await admin
    .from("habits")
    .insert({
      user_id: user.id,
      name: "Read",
      created_at: new Date(Date.now() - 14 * 86_400_000).toISOString(),
    })
    .select("id")
    .single()
  const logs = await admin.from("habit_logs").insert(
    [1, 2, 3, 4, 5, 6].map((n) => ({
      user_id: user.id,
      habit_id: habit!.id,
      local_date: addDays(today, -n),
    })),
  )
  expect(logs.error).toBeNull()

  // A goal with no milestones yet.
  const goal = await admin
    .from("goals")
    .insert({ user_id: user.id, title: "Run a 10K" })
  expect(goal.error).toBeNull()

  await page.goto("/login")
  await logIn(page, user.email, user.password)
  await expect(page).toHaveURL(/\/today$/)
})

test.afterEach(async () => {
  await deleteTestUser(user)
})

test("ideas for today come from real data and can be set aside", async ({
  page,
}) => {
  const ideas = page.getByRole("list", { name: "Ideas for today" })
  await expect(ideas).toContainText(
    "One more check-in for a 7-day streak on Read!",
  )
  await expect(ideas).toContainText(
    '"Run a 10K" has no next step yet. What\'s one small milestone?',
  )

  // "Not today" hides it, and it stays hidden for the rest of the day.
  await ideas.getByRole("button", { name: /^Not today: "Run a 10K"/ }).click()
  await expect(ideas).not.toContainText("Run a 10K")
  await page.reload()
  await expect(
    page.getByRole("list", { name: "Ideas for today" }),
  ).toContainText("7-day streak on Read")
  await expect(
    page.getByRole("list", { name: "Ideas for today" }),
  ).not.toContainText("Run a 10K")

  // The action goes where it says.
  await page
    .getByRole("list", { name: "Ideas for today" })
    .getByRole("link", { name: "Check in" })
    .click()
  await expect(page).toHaveURL(/\/habits$/)
})

test("History shows patterns from recent weeks", async ({ page }) => {
  await page.goto("/history")
  await expect(page.getByRole("list", { name: "Your patterns" })).toContainText(
    "Your longest streak going: Read, 6 days.",
  )
})
