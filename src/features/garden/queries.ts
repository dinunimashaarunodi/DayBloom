import "server-only"

import { cache } from "react"

import { getUserToday } from "@/features/tasks/queries"
import { getCurrentUser } from "@/lib/auth/session"
import { addDays, startOfWeek, type LocalDate } from "@/lib/dates/local-date"
import { createClient } from "@/lib/supabase/server"

import { GARDEN_WINDOW_DAYS, parseMonthReport } from "./logic"

export type { MonthReport } from "./logic"

/** Active days in the garden's window and this week (one query). */
export const getGarden = cache(async () => {
  await getCurrentUser()
  const { today } = await getUserToday()
  const supabase = await createClient()
  const windowStart = addDays(today, -(GARDEN_WINDOW_DAYS - 1))
  const weekStart = startOfWeek(today)
  const from = weekStart < windowStart ? weekStart : windowStart
  const { data, error } = await supabase.rpc("my_active_days", {
    from_day: from,
    to_day: today,
  })
  if (error) throw new Error("We couldn't load your garden.")
  const days = new Set<string>(data)
  const inWindow = [...days].filter((d) => d >= windowStart).length
  return { today, activeDays: inWindow, active: days }
})

/** One month's Bloom report (month = the first of the month). */
export async function getMonthReport(month: LocalDate) {
  await getCurrentUser()
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("my_month_report", {
    month_start: month,
  })
  if (error) throw new Error("We couldn't load your Bloom report.")
  return parseMonthReport(data)
}
