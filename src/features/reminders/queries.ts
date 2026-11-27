import "server-only"

import { getCurrentUser } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

export type ReminderSettings = {
  morning_enabled: boolean
  morning_time: string
  evening_enabled: boolean
  evening_time: string
  habits_enabled: boolean
  habits_time: string
  review_enabled: boolean
  review_time: string
  weekly_enabled: boolean
  weekly_time: string
  paused: boolean
  quiet_start: string | null
  quiet_end: string | null
  daily_limit: number
}

/** Off at 08:00 and 20:30 until the user saves their own choice. */
const DEFAULTS: ReminderSettings = {
  morning_enabled: false,
  morning_time: "08:00",
  evening_enabled: false,
  evening_time: "20:30",
  habits_enabled: false,
  habits_time: "19:00",
  review_enabled: false,
  review_time: "18:00",
  weekly_enabled: false,
  weekly_time: "18:00",
  paused: false,
  quiet_start: null,
  quiet_end: null,
  daily_limit: 3,
}

/** The user's reminder settings and how many devices can receive them. */
export async function getReminders(): Promise<{
  settings: ReminderSettings
  devices: number
}> {
  const user = await getCurrentUser()
  const supabase = await createClient()
  const [settings, devices] = await Promise.all([
    supabase
      .from("reminder_settings")
      .select(
        "morning_enabled, morning_time, evening_enabled, evening_time, habits_enabled, habits_time, review_enabled, review_time, weekly_enabled, weekly_time, paused, quiet_start, quiet_end, daily_limit",
      )
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("push_subscriptions")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id),
  ])
  if (settings.error || devices.error) {
    throw new Error("We couldn't load your reminders.")
  }
  const row = settings.data ?? DEFAULTS
  return {
    // Postgres returns "08:00:00"; the form works in "HH:MM".
    settings: {
      ...row,
      morning_time: row.morning_time.slice(0, 5),
      evening_time: row.evening_time.slice(0, 5),
      habits_time: row.habits_time.slice(0, 5),
      review_time: row.review_time.slice(0, 5),
      weekly_time: row.weekly_time.slice(0, 5),
      quiet_start: row.quiet_start?.slice(0, 5) ?? null,
      quiet_end: row.quiet_end?.slice(0, 5) ?? null,
    },
    devices: devices.count ?? 0,
  }
}
