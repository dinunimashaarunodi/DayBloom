import { expect, test, type Page } from "@playwright/test"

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
  await page.goto("/login")
  await logIn(page, user.email, user.password)
  await expect(page).toHaveURL(/\/today$/)
})

test.afterEach(async () => {
  await deleteTestUser(user)
})

const celebration = (page: Page) =>
  page.getByRole("status").filter({ hasText: /🌸|🌱|🎉/ })

test("finishing the day's last task celebrates, once", async ({ page }) => {
  const today = todayIn(TZ, new Date())
  const { error } = await adminClient()
    .from("tasks")
    .insert({ user_id: user.id, title: "Water the plants", due_date: today })
  expect(error).toBeNull()
  await page.reload()

  await page
    .getByRole("checkbox", { name: "Mark as done: Water the plants" })
    .click()
  await expect(celebration(page)).toContainText(
    "All done for today. Well bloomed!",
  )

  // Once a day: coming back to Today doesn't repeat it.
  await page.reload()
  await expect(
    page.getByRole("heading", { name: "Done today · 1" }),
  ).toBeVisible()
  await page.waitForTimeout(1_000)
  await expect(celebration(page)).toHaveCount(0)
})

test("a 7-day habit streak is celebrated", async ({ page }) => {
  const today = todayIn(TZ, new Date())
  const admin = adminClient()
  const { data: habit } = await admin
    .from("habits")
    .insert({
      user_id: user.id,
      name: "Read",
      created_at: new Date(Date.now() - 14 * 86_400_000).toISOString(),
    })
    .select("id")
    .single()
  const { error } = await admin.from("habit_logs").insert(
    [1, 2, 3, 4, 5, 6].map((n) => ({
      user_id: user.id,
      habit_id: habit!.id,
      local_date: addDays(today, -n),
    })),
  )
  expect(error).toBeNull()

  await page.goto("/habits")
  await page.getByRole("button", { name: /^Read, .* \(today\)/ }).click()
  await expect(celebration(page)).toContainText("7-day streak: Read!")
})

test("achieving a goal is celebrated, in the page and the bell", async ({
  page,
}) => {
  const { data: goal } = await adminClient()
    .from("goals")
    .insert({ user_id: user.id, title: "Run a 10K" })
    .select("id")
    .single()
  await page.goto(`/goals/${goal!.id}`)
  await expect(
    page.getByRole("heading", { name: "Run a 10K", level: 1 }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Mark as achieved" }).click()
  await expect(celebration(page)).toContainText("Goal achieved: Run a 10K")

  const bell = page
    .getByRole("button", { name: "Notifications, 1 unread" })
    .filter({ visible: true })
  await expect(async () => {
    await page.reload()
    await expect(bell).toBeVisible({ timeout: 2_000 })
  }).toPass()
  await bell.click()
  await expect(
    page
      .getByRole("region", { name: "Notifications" })
      .filter({ visible: true }),
  ).toContainText("Goal achieved: Run a 10K")
})
