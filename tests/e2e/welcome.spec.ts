import { expect, test } from "@playwright/test"

import {
  adminClient,
  createTestUser,
  deleteTestUser,
  type TestUser,
} from "../support/supabase"
import { logIn } from "./helpers"

let user: TestUser

test.beforeEach(async ({ page }) => {
  user = await createTestUser(
    { display_name: "Ama", timezone: "Asia/Colombo" },
    { welcomed: false },
  )
  await page.goto("/login")
  await logIn(page, user.email, user.password)
  await expect(page).toHaveURL(/\/welcome$/)
})

test.afterEach(async () => {
  await deleteTestUser(user)
})

test("a new account chooses areas, a habit and a reminder, once", async ({
  page,
}) => {
  await expect(page.getByText("Welcome, Ama!")).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "What would you like to grow?" }),
  ).toBeVisible()
  await page.getByRole("checkbox", { name: /^Finance/ }).uncheck()
  await page.getByRole("checkbox", { name: /^Languages/ }).uncheck()
  await page.getByRole("button", { name: "Next" }).click()

  await expect(
    page.getByRole("heading", { name: "Start with a small habit" }),
  ).toBeFocused()
  await page.getByRole("checkbox", { name: "Go for a walk" }).check()
  await page.getByRole("button", { name: "Next" }).click()

  await expect(
    page.getByRole("heading", { name: "Gentle reminders" }),
  ).toBeVisible()
  await page.getByRole("checkbox", { name: /^Morning plan/ }).check()
  await page.getByLabel("Morning plan time").fill("07:30")
  await page.getByRole("button", { name: "Start my day" }).click()

  await expect(page).toHaveURL(/\/today$/)
  const menu = page.getByRole("navigation", { name: "Main" }).filter({
    visible: true,
  })
  await expect(menu.getByRole("link", { name: "Habits" })).toBeVisible()
  await expect(menu.getByRole("link", { name: "Finance" })).toHaveCount(0)
  await expect(menu.getByRole("link", { name: "Languages" })).toHaveCount(0)

  // What was chosen was saved.
  const admin = adminClient()
  const { data: habits } = await admin
    .from("habits")
    .select("name")
    .eq("user_id", user.id)
  expect(habits).toEqual([{ name: "Go for a walk" }])
  const { data: reminders } = await admin
    .from("reminder_settings")
    .select("morning_enabled, morning_time, evening_enabled")
    .eq("user_id", user.id)
    .single()
  expect(reminders).toEqual({
    morning_enabled: true,
    morning_time: "07:30:00",
    evening_enabled: false,
  })

  // Only once: the welcome page now goes straight to Today.
  await page.goto("/welcome")
  await expect(page).toHaveURL(/\/today$/)

  // Areas can be shown again from Settings.
  await page.goto("/settings")
  await expect(
    page.getByRole("heading", { name: "Your areas", level: 2 }),
  ).toBeVisible()
  const finance = page.getByRole("checkbox", { name: /^Finance/ })
  await expect(finance).not.toBeChecked()
  await finance.check()
  await page.getByRole("button", { name: "Save your areas" }).click()
  await expect(page.getByText("Your areas are saved.")).toBeVisible()
  await expect(menu.getByRole("link", { name: "Finance" })).toBeVisible()
})

test("the welcome can be skipped", async ({ page }) => {
  await page.getByRole("button", { name: "Skip for now" }).click()
  await expect(page).toHaveURL(/\/today$/)
  await expect(
    page.getByRole("navigation", { name: "Main" }).filter({ visible: true }),
  ).toContainText("Finance")
  await page.goto("/welcome")
  await expect(page).toHaveURL(/\/today$/)
})
