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
  user = await createTestUser({ display_name: "Ama", timezone: "Asia/Colombo" })
  await page.goto("/login")
  await logIn(page, user.email, user.password)
  await expect(page).toHaveURL(/\/today$/)
})

test.afterEach(async () => {
  await deleteTestUser(user)
})

test("choose reminder times in Settings", async ({ page }) => {
  await page.goto("/settings")
  await expect(page.getByRole("heading", { name: "Reminders" })).toBeVisible()

  // This test browser can't receive pushes; the device section says so
  // plainly instead of offering a button that can't work.
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /device|browser|Notifications/ }),
  ).toHaveText(/Reminders are (off|on)|can't show reminders|blocked/)

  const morning = page.getByRole("checkbox", { name: "Morning plan" })
  await expect(morning).not.toBeChecked()
  await morning.check()
  await page.getByLabel("Morning plan time").fill("07:15")
  await page.getByRole("checkbox", { name: "Evening reflection" }).check()
  await page.getByLabel("Evening reflection time").fill("21:45")
  // Calm controls: quiet hours that cover the evening time, and a limit.
  await page.getByLabel("Quiet from").fill("21:00")
  await page.getByLabel("until").fill("07:00")
  await page
    .getByRole("combobox", { name: "At most, per day" })
    .selectOption("2")
  await page.getByRole("button", { name: "Save reminder settings" }).click()
  await expect(page.getByText("Reminder settings saved.")).toBeVisible()

  const { data } = await adminClient()
    .from("reminder_settings")
    .select(
      "morning_enabled, morning_time, evening_enabled, evening_time, paused, quiet_start, quiet_end, daily_limit",
    )
    .eq("user_id", user.id)
    .single()
  expect(data).toEqual({
    morning_enabled: true,
    morning_time: "07:15:00",
    evening_enabled: true,
    evening_time: "21:45:00",
    paused: false,
    quiet_start: "21:00:00",
    quiet_end: "07:00:00",
    daily_limit: 2,
  })

  await page.reload()
  await expect(
    page.getByRole("checkbox", { name: "Morning plan" }),
  ).toBeChecked()
  await expect(page.getByLabel("Morning plan time")).toHaveValue("07:15")
  // The evening reminder falls in the quiet hours, and the page says so.
  await expect(
    page.getByText("Evening reflection falls in your quiet hours"),
  ).toBeVisible()

  // Turning one off keeps its time for later.
  await page.getByRole("checkbox", { name: "Evening reflection" }).uncheck()
  await page.getByRole("button", { name: "Save reminder settings" }).click()
  await expect(page.getByText("Reminder settings saved.")).toBeVisible()
  await expect
    .poll(async () => {
      const { data: row } = await adminClient()
        .from("reminder_settings")
        .select("evening_enabled, evening_time")
        .eq("user_id", user.id)
        .single()
      return row
    })
    .toEqual({ evening_enabled: false, evening_time: "21:45:00" })
})

test("the bell lists reminders, marks them read and dismisses them", async ({
  page,
}) => {
  const { error } = await adminClient()
    .from("notifications")
    .insert([
      {
        user_id: user.id,
        kind: "morning",
        title: "Good morning",
        body: "You have 2 tasks planned today.",
        url: "/today",
      },
      {
        user_id: user.id,
        kind: "evening",
        title: "How did today go?",
        body: "Take a minute to notice how your day went.",
        url: "/today",
      },
    ])
  expect(error).toBeNull()
  await page.reload()

  const bell = page
    .getByRole("button", { name: "Notifications, 2 unread" })
    .filter({ visible: true })
  await expect(bell).toBeVisible()
  await bell.click()
  const panel = page
    .getByRole("region", { name: "Notifications" })
    .filter({ visible: true })
  await expect(panel).toContainText("You have 2 tasks planned today.")
  await expect(panel.getByRole("img", { name: "New" })).toHaveCount(2)

  // Opening the bell marks them read.
  await expect
    .poll(async () => {
      const { count } = await adminClient()
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id)
        .is("read_at", null)
      return count
    })
    .toBe(0)

  await panel
    .getByRole("button", { name: "Dismiss: How did today go?" })
    .click()
  await expect(panel).not.toContainText("How did today go?")
  await page.keyboard.press("Escape")
  await expect(
    page
      .getByRole("button", { name: "Notifications", exact: true })
      .filter({ visible: true }),
  ).toBeVisible()
})
