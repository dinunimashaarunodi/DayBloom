import { expect, test, type Page } from "@playwright/test"

import { todayIn } from "@/lib/dates/local-date"

import {
  adminClient,
  createTestUser,
  deleteTestUser,
  type TestUser,
} from "../support/supabase"
import { logIn } from "./helpers"

// The app talks to tests/support/fake-gemini.mjs here, never the real API.
let user: TestUser
const TZ = "Asia/Colombo"

/** A stand-in for the browser's speech recognition and speech output. */
const FAKE_SPEECH = `
  (() => {
    let active = null
    class FakeRecognition {
      start() { active = this }
      stop() { if (active === this) { active = null; this.onend && this.onend() } }
      abort() { this.stop() }
    }
    window.webkitSpeechRecognition = FakeRecognition
    window.SpeechRecognition = FakeRecognition
    window.__speak = (text) => {
      if (!active) return false
      const result = { isFinal: true, 0: { transcript: text }, length: 1 }
      active.onresult({ resultIndex: 0, results: [result] })
      return true
    }
    window.__spoken = []
    window.speechSynthesis.speak = (u) => {
      window.__spoken.push(u.text)
      setTimeout(() => u.onend && u.onend(), 10)
    }
  })()
`

test.beforeEach(async ({ page }) => {
  user = await createTestUser({ display_name: "Ama", timezone: TZ })
  await page.addInitScript(FAKE_SPEECH)
  await page.goto("/login")
  await logIn(page, user.email, user.password)
  await expect(page).toHaveURL(/\/today$/)
})

test.afterEach(async () => {
  await deleteTestUser(user)
})

async function turnOnAi() {
  const { error } = await adminClient()
    .from("profiles")
    .update({ ai_enabled: true })
    .eq("user_id", user.id)
  expect(error).toBeNull()
}

/** Opens Bloom (the corner button) and returns its panel. */
async function openBloom(page: Page) {
  await page.getByRole("button", { name: /^Bloom assistant/ }).click()
  return page.getByRole("region", { name: "Bloom assistant" })
}

test("Bloom adds a typed request straight away, with Undo", async ({
  page,
}) => {
  // Off by default: no assistant button.
  await expect(page.getByRole("heading", { name: "Today's plan" })).toBeVisible(
    { timeout: 30_000 },
  )
  await expect(
    page.getByRole("button", { name: /^Bloom assistant/ }),
  ).toHaveCount(0)

  await page.goto("/settings")
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible()
  await page.getByRole("checkbox", { name: /Turn on AI helpers/ }).check()
  await page.getByRole("button", { name: "Save AI settings" }).click()
  await expect(page.getByText("AI helpers are on.")).toBeVisible()

  await page.goto("/today")
  const bloom = await openBloom(page)
  const box = bloom.getByRole("textbox", { name: "Ask Bloom" })

  // Unclear requests get a question back, and nothing is added.
  await box.fill("hmm, the thing")
  await bloom.getByRole("button", { name: "Send to Bloom" }).click()
  await expect(bloom).toContainText("Is that a task, a payment or a workout?")

  await box.fill("remind me to call the bank")
  await bloom.getByRole("button", { name: "Send to Bloom" }).click()
  await expect(bloom).toContainText("Added task: “Call the bank”, due today")
  const today = page
    .getByRole("list", { name: "Today" })
    .filter({ visible: true })
  await expect(today.getByText("Call the bank")).toBeVisible()

  await bloom
    .getByRole("button", {
      name: "Undo: Added task: “Call the bank”, due today",
    })
    .click()
  await expect(bloom.getByRole("button", { name: /^Undone:/ })).toBeDisabled()
  await expect(today.getByText("Call the bank")).toHaveCount(0)

  const { data } = await adminClient()
    .from("tasks")
    .select("deleted_at")
    .eq("user_id", user.id)
  expect(data).toHaveLength(1)
  expect(data![0]!.deleted_at).not.toBeNull()
})

test("hands-free: “Hey Bloom” logs a workout and says so", async ({ page }) => {
  await turnOnAi()
  await page.reload()
  const bloom = await openBloom(page)
  await bloom.getByRole("checkbox", { name: /Hands-free/ }).check()
  await expect(bloom).toContainText("Listening for “Hey Bloom”")

  // Speech without the wake word is ignored.
  await page.evaluate(() =>
    (window as unknown as { __speak: (t: string) => boolean }).__speak(
      "I went for a walk",
    ),
  )
  await expect(bloom).not.toContainText("Added")

  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { __speak: (t: string) => boolean }).__speak(
          "Hey Bloom, I went for a walk",
        ),
      ),
    )
    .toBe(true)
  await expect(bloom).toContainText("Added workout: walk · 25 min · today")
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { __spoken: string[] }).__spoken,
      ),
    )
    .toContain("Added workout: walk · 25 min · today")

  const { count } = await adminClient()
    .from("workouts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
  expect(count).toBe(1)

  // Remembered on this device.
  await page.reload()
  await page.getByRole("button", { name: /listening for “Hey Bloom”/ }).click()
  await expect(
    page
      .getByRole("region", { name: "Bloom assistant" })
      .getByRole("checkbox", { name: /Hands-free/ }),
  ).toBeChecked()
})

test("the language coach corrects an entry and adds a word", async ({
  page,
}) => {
  const admin = adminClient()
  await turnOnAi()
  const { data: language, error } = await admin
    .from("languages")
    .insert({ user_id: user.id, name: "Spanish" })
    .select("id")
    .single()
  expect(error).toBeNull()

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

test("“Plan my day” orders today's tasks, and Undo restores them", async ({
  page,
}) => {
  const admin = adminClient()
  const today = todayIn(TZ, new Date())
  await turnOnAi()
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
  const order = async () =>
    (
      await admin
        .from("tasks")
        .select("title")
        .eq("user_id", user.id)
        .order("position")
    ).data?.map((t) => t.title)

  await page.reload()
  const bloom = await openBloom(page)
  await bloom.getByRole("textbox", { name: "Ask Bloom" }).fill("plan my day")
  await bloom.getByRole("button", { name: "Send to Bloom" }).click()
  await expect(bloom).toContainText(
    "Put today's tasks in a suggested order, starting with “Buy milk”",
  )
  expect(await order()).toEqual(["Buy milk", "Write the report"])

  await bloom.getByRole("button", { name: /^Undo: Put today's tasks/ }).click()
  await expect(bloom.getByRole("button", { name: /^Undone:/ })).toBeVisible()
  expect(await order()).toEqual(["Write the report", "Buy milk"])
  // Still both due today: planning never moves a task to another day.
  const { count } = await admin
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("due_date", today)
  expect(count).toBe(2)
})

test("the Bloom report writes its reflection by itself", async ({ page }) => {
  const admin = adminClient()
  await turnOnAi()
  const { error } = await admin.from("journal_entries").insert({
    user_id: user.id,
    body: "A good day.",
    local_date: todayIn(TZ, new Date()),
  })
  expect(error).toBeNull()

  await page.goto("/report")
  await expect(
    page.getByRole("heading", { name: "Bloom report" }),
  ).toBeVisible()
  const banner = page.getByRole("region", { name: "Month in a sentence" })
  await expect(banner).toContainText("You showed up on 1 days this month.")
  await expect(banner).toContainText("Keep the small wins coming.")

  // Saved: shown again without writing a new one.
  await page.reload()
  await expect(banner).toContainText("You showed up on 1 days this month.")
  const { count } = await admin
    .from("ai_requests")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
  expect(count).toBe(1)
})
