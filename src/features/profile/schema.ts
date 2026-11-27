import { z } from "zod"

import { localTimeSchema } from "@/lib/dates/local-date"
import { isValidTimeZone } from "@/lib/dates/timezone"
import { MODULE_KEYS, type ModuleKey } from "@/lib/modules"

export const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .max(80, "Use 80 characters or fewer.")
    .transform((value) => value || null),
  timezone: z
    .string()
    .refine(isValidTimeZone, "Choose a timezone from the list."),
})

export type ProfileInput = z.infer<typeof profileSchema>

/** Areas to show; every other optional area is hidden. */
export const areasSchema = z.object({
  shown: z.array(z.enum(MODULE_KEYS, "Choose areas from the list.")),
})

/** The hidden areas for a set of shown ones. */
export function hiddenFor(shown: readonly ModuleKey[]): ModuleKey[] {
  return MODULE_KEYS.filter((key) => !shown.includes(key))
}

/** Habits offered in the welcome flow (all optional, every day). */
export const STARTER_HABITS = [
  "Drink a glass of water",
  "Read for 10 minutes",
  "Stretch for 5 minutes",
  "Go for a walk",
  "Write one line about my day",
] as const

/** A checkbox submits "on" when ticked and nothing when not. */
const onOff = z
  .string()
  .optional()
  .transform((value) => value === "on")

/** The welcome flow's answers. */
export const welcomeSchema = z
  .object({
    shown: z.array(z.enum(MODULE_KEYS, "Choose areas from the list.")),
    habits: z.array(z.enum(STARTER_HABITS, "Choose habits from the list.")),
    morningEnabled: onOff,
    morningTime: localTimeSchema,
    eveningEnabled: onOff,
    eveningTime: localTimeSchema,
  })
  .transform((data) => ({
    ...data,
    // Starter habits only make sense when Habits is shown.
    habits: data.shown.includes("habits") ? data.habits : [],
  }))

export type WelcomeInput = z.infer<typeof welcomeSchema>
