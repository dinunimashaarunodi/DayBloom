import "server-only"

import { getProfile } from "@/features/profile/queries"
import { getUserToday } from "@/features/tasks/queries"
import { getCurrentUser } from "@/lib/auth/session"
import { isAiConfigured } from "@/lib/ai/gemini"
import { createClient } from "@/lib/supabase/server"

import { AI_DAILY_LIMIT } from "./logic"
import type { MonthReflection } from "./reflection"

/** Whether AI helpers can run for this person, and today's usage. */
export async function getAiStatus() {
  const user = await getCurrentUser()
  const [profile, { today }] = await Promise.all([getProfile(), getUserToday()])
  const supabase = await createClient()
  const { count, error } = await supabase
    .from("ai_requests")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("local_date", today)
  if (error) throw new Error("We couldn't load your AI settings.")
  return {
    enabled: profile.aiEnabled,
    configured: isAiConfigured(),
    usedToday: count ?? 0,
    limit: AI_DAILY_LIMIT,
  }
}

/** The saved reflection for a month (the first of the month), or null. */
export async function getMonthReflection(
  month: string,
): Promise<(MonthReflection & { writtenAt: string }) | null> {
  const user = await getCurrentUser()
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("month_reflections")
    .select("reflection, suggestion, written_at")
    .eq("user_id", user.id)
    .eq("month", month)
    .maybeSingle()
  if (error) throw new Error("We couldn't load your reflection.")
  return data
    ? {
        reflection: data.reflection,
        suggestion: data.suggestion,
        writtenAt: data.written_at,
      }
    : null
}
