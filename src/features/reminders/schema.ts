import { z } from "zod"

import { localTimeSchema } from "@/lib/dates/local-date"

/** A checkbox submits "on" when ticked and nothing when not. */
const checkbox = z
  .string()
  .optional()
  .transform((value) => value === "on")

/** "" from an empty time input means "not set". */
const optionalTime = z
  .union([z.literal(""), localTimeSchema])
  .optional()
  .transform((value) => value || null)

export const reminderSettingsSchema = z
  .object({
    morningEnabled: checkbox,
    morningTime: localTimeSchema,
    eveningEnabled: checkbox,
    eveningTime: localTimeSchema,
    habitsEnabled: checkbox,
    habitsTime: localTimeSchema,
    reviewEnabled: checkbox,
    reviewTime: localTimeSchema,
    weeklyEnabled: checkbox,
    weeklyTime: localTimeSchema,
    paused: checkbox,
    quietStart: optionalTime,
    quietEnd: optionalTime,
    dailyLimit: z.enum(["1", "2", "3", "4", "5"], "Choose a number."),
  })
  .superRefine((v, ctx) => {
    if ((v.quietStart === null) !== (v.quietEnd === null)) {
      ctx.addIssue({
        code: "custom",
        path: [v.quietStart === null ? "quietStart" : "quietEnd"],
        message: "Set both times, or neither.",
      })
    }
  })
  .transform((v) => ({
    morning_enabled: v.morningEnabled,
    morning_time: v.morningTime,
    evening_enabled: v.eveningEnabled,
    evening_time: v.eveningTime,
    habits_enabled: v.habitsEnabled,
    habits_time: v.habitsTime,
    review_enabled: v.reviewEnabled,
    review_time: v.reviewTime,
    weekly_enabled: v.weeklyEnabled,
    weekly_time: v.weeklyTime,
    paused: v.paused,
    quiet_start: v.quietStart,
    quiet_end: v.quietEnd,
    daily_limit: Number(v.dailyLimit),
  }))

/** A browser's push subscription, as PushSubscription.toJSON() gives it. */
export const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1000),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
})
