// AI reflection on a month's Bloom report. Pure and unit-tested. Only the
// month's numbers are sent, never journal text or task titles.
import { z } from "zod"

import type { MonthReport } from "@/features/garden/queries"

export const reflectionReplySchema = z.object({
  reflection: z.string(),
  suggestion: z.string(),
})
export type ReflectionReply = z.infer<typeof reflectionReplySchema>

export type MonthReflection = {
  reflection: string
  suggestion: string | null
}

/** Clips the reply to what the table accepts; null if there's nothing usable. */
export function toReflection(reply: ReflectionReply): MonthReflection | null {
  const reflection = reply.reflection.trim().slice(0, 1000)
  if (!reflection) return null
  const suggestion = reply.suggestion.trim().slice(0, 400)
  return { reflection, suggestion: suggestion || null }
}

/** The month's numbers as plain lines; zero counts are left out. */
export function reportFacts(report: MonthReport): string[] {
  const lines: [number, string][] = [
    [report.active_days, `Active days: ${report.active_days}`],
    [report.tasks_done, `Tasks finished: ${report.tasks_done}`],
    [report.habit_checkins, `Habit check-ins: ${report.habit_checkins}`],
    [
      report.top_habit ? report.top_habit_checkins : 0,
      `Most kept habit: ${report.top_habit} (${report.top_habit_checkins} check-ins)`,
    ],
    [
      report.workouts,
      `Workouts: ${report.workouts} (${report.workout_minutes} minutes)`,
    ],
    [report.focus_minutes, `Focus minutes: ${report.focus_minutes}`],
    [report.journal_entries, `Journal entries: ${report.journal_entries}`],
    [report.reflections, `Days reflected on: ${report.reflections}`],
    [
      report.average_mood ?? 0,
      `Average mood: ${report.average_mood?.toFixed(1)} out of 5`,
    ],
    [report.words_learned, `Words learned: ${report.words_learned}`],
    [
      report.practice_minutes,
      `Language practice minutes: ${report.practice_minutes}`,
    ],
    [report.goals_achieved, `Goals achieved: ${report.goals_achieved}`],
  ]
  return lines.filter(([n]) => n > 0).map(([, line]) => line)
}

export const monthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-01$/, "Choose a month.")
