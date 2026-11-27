import { expect, test } from "@playwright/test"

import {
  addDays,
  addMonths,
  startOfMonth,
  todayIn,
} from "@/lib/dates/local-date"

import {
  adminClient,
  createTestUser,
  deleteTestUser,
  type TestUser,
} from "../support/supabase"
import { logIn } from "./helpers"

const TZ = "Asia/Colombo"
let user: TestUser

test.beforeEach(async () => {
  user = await createTestUser({ display_name: "Ama", timezone: TZ })
  const today = todayIn(TZ, new Date())
  const lastMonth = addMonths(startOfMonth(today), -1)
  const admin = adminClient()

  // Four active days just before today (journal), and three workouts early
  // last month for the report.
  const journal = await admin.from("journal_entries").insert(
    [1, 2, 3, 4].map((n) => ({
      user_id: user.id,
      body: `Day ${n}`,
      local_date: addDays(today, -n),
    })),
  )
  expect(journal.error).toBeNull()
  const workouts = await admin.from("workouts").insert(
    [0, 1, 2].map((n) => ({
      user_id: user.id,
      kind: "walk",
      duration_minutes: 20,
      local_date: addDays(lastMonth, n),
    })),
  )
  expect(workouts.error).toBeNull()
})

test.afterEach(async () => {
  await deleteTestUser(user)
})

test("the garden grows with active days and links to the Bloom report", async ({
  page,
}) => {
  await page.goto("/login")
  await logIn(page, user.email, user.password)
  await expect(page).toHaveURL(/\/today$/)

  const garden = page.getByRole("region", { name: "Your garden" })
  await expect(garden).toContainText("Growing")
  await expect(garden).toContainText("4 active days in the last 28")
  await expect(garden.getByRole("list", { name: "This week" })).toBeVisible()

  await garden.getByRole("link", { name: "Bloom report" }).click()
  await expect(
    page.getByRole("heading", { name: "Bloom report", level: 1 }),
  ).toBeVisible()

  // Last month: three workouts, swipeable cards with arrow buttons.
  await page.getByRole("link", { name: /^Previous month:/ }).click()
  await expect(page).toHaveURL(/\/report\?month=\d{4}-\d{2}$/)
  const highlights = page.getByRole("list", { name: /highlights$/ })
  await expect(highlights).toContainText("Workouts")
  await expect(highlights).toContainText("1 h of moving your body.")
  await expect(
    page.getByRole("region", { name: "Month in a sentence" }),
  ).toContainText(/You showed up on \d+ days?\./)
  await page.getByRole("button", { name: "Next card" }).click()

  // Nothing beyond this month; an empty month says so kindly.
  await page.goto("/report?month=2001-01")
  await expect(
    page.getByRole("heading", { name: "Nothing grown in January 2001 yet" }),
  ).toBeVisible()
})
