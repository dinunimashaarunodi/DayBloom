import { expect, test } from "@playwright/test"

import {
  adminClient,
  createTestUser,
  deleteTestUser,
  type TestUser,
} from "../support/supabase"
import { logIn } from "./helpers"

let user: TestUser

/** What the fake below adds to window. */
type SpeechWindow = Window & {
  __speak: (text: string, isFinal: boolean) => boolean
  __lastLang: string | null
}

/**
 * A stand-in for the browser's speech recognition (no real microphone in
 * tests). `window.__speak(text, final)` delivers a phrase to the open session.
 */
const FAKE_SPEECH = `
  (() => {
    let active = null
    window.__lastLang = null
    class FakeRecognition {
      start() { active = this; window.__lastLang = this.lang }
      stop() { if (active === this) { active = null; this.onend && this.onend() } }
      abort() { this.stop() }
    }
    window.webkitSpeechRecognition = FakeRecognition
    window.SpeechRecognition = FakeRecognition
    window.__speak = (text, isFinal) => {
      if (!active) return false
      const result = { isFinal, 0: { transcript: text }, length: 1 }
      active.onresult({ resultIndex: 0, results: [result] })
      return true
    }
  })()
`

test.beforeEach(async ({ page }) => {
  user = await createTestUser({ display_name: "Ama", timezone: "Asia/Colombo" })
  const { error } = await adminClient()
    .from("languages")
    .insert({ user_id: user.id, name: "Spanish" })
  expect(error).toBeNull()
  await page.addInitScript(FAKE_SPEECH)
  await page.goto("/login")
  await logIn(page, user.email, user.password)
  await expect(page).toHaveURL(/\/today$/)
})

test.afterEach(async () => {
  await deleteTestUser(user)
})

test("speak a journal entry in the language you're learning", async ({
  page,
}) => {
  const response = await page.goto("/journal/new")
  // The microphone is allowed for this site (and nothing else).
  expect(response!.headers()["permissions-policy"]).toContain(
    "microphone=(self)",
  )
  await expect(
    page.getByRole("heading", { name: "New entry", level: 1 }),
  ).toBeVisible()

  // Languages from the Languages section are offered first.
  const language = page.getByRole("combobox", {
    name: "Voice typing language",
  })
  await expect(
    language.locator('optgroup[label="Languages you\'re learning"] option'),
  ).toHaveText(["Spanish (Spain)", "Spanish (Mexico)"])
  await language.selectOption("es-ES")

  const body = page.getByRole("textbox", { name: "Entry" })
  await body.fill("Hoy:")
  const mic = page.getByRole("button", { name: "Speak to write" })
  await expect(async () => {
    await mic.click({ timeout: 2_000 })
    await expect(
      page.getByRole("button", { name: "Stop voice typing" }),
    ).toHaveAttribute("aria-pressed", "true", { timeout: 1_000 })
  }).toPass()
  expect(
    await page.evaluate(() => (window as unknown as SpeechWindow).__lastLang),
  ).toBe("es-ES")

  // Words appear while speaking, and are added when each phrase is done.
  await page.evaluate(() =>
    (window as unknown as SpeechWindow).__speak("hola me", false),
  )
  await expect(page.getByText("hola me", { exact: true })).toBeVisible()
  await page.evaluate(() =>
    (window as unknown as SpeechWindow).__speak("Hola, me llamo Ama.", true),
  )
  await page.evaluate(() =>
    (window as unknown as SpeechWindow).__speak("Hace sol. ", true),
  )
  await expect(body).toHaveValue("Hoy: Hola, me llamo Ama. Hace sol.")

  await page.getByRole("button", { name: "Stop voice typing" }).click()
  await expect(
    page.getByRole("button", { name: "Speak to write" }),
  ).toBeVisible()

  // The spoken text is saved like typed text.
  await page.getByRole("button", { name: "Save entry" }).click()
  await expect(page.getByRole("article")).toHaveText(
    "Hoy: Hola, me llamo Ama. Hace sol.",
  )

  // The chosen language is remembered on this device.
  await page.goto("/journal/new")
  await expect(
    page.getByRole("heading", { name: "New entry", level: 1 }),
  ).toBeVisible()
  await expect(
    page.getByRole("combobox", { name: "Voice typing language" }),
  ).toHaveValue("es-ES")
})
