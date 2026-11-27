// "Your patterns": a few honest observations from the person's own data.
// Pure and unit-tested. Only shown with enough data, and never discouraging.
import { formatLocalDate, type LocalDate } from "@/lib/dates/local-date"
import { formatMinutes } from "@/lib/duration"

export type Insight = { id: string; text: string }

export type InsightInput = {
  /** Reviewed days with a mood (1–5). */
  moods: { date: LocalDate; mood: number }[]
  workoutDays: LocalDate[]
  /** Focus minutes per day for the last week. */
  focus: { date: LocalDate; minutes: number }[]
  /** Current streak per active habit. */
  habitStreaks: { name: string; streak: number }[]
}

/** Days needed on each side before comparing moods. */
const MIN_MOOD_DAYS = 3

const average = (values: number[]) =>
  values.reduce((sum, v) => sum + v, 0) / values.length

export function buildInsights(input: InsightInput): Insight[] {
  const insights: Insight[] = []

  // Mood on workout days vs other days: shared only when it's encouraging.
  const workouts = new Set(input.workoutDays)
  const active = input.moods.filter((m) => workouts.has(m.date))
  const rest = input.moods.filter((m) => !workouts.has(m.date))
  if (active.length >= MIN_MOOD_DAYS && rest.length >= MIN_MOOD_DAYS) {
    const a = average(active.map((m) => m.mood))
    const r = average(rest.map((m) => m.mood))
    if (a - r >= 0.3) {
      insights.push({
        id: "mood-workouts",
        text: `Your mood tends to be higher on days you move (${a.toFixed(1)} vs ${r.toFixed(1)} out of 5).`,
      })
    }
  }

  // Best focus day of the last week.
  const best = [...input.focus].sort((x, y) => y.minutes - x.minutes)[0]
  if (best && best.minutes > 0) {
    insights.push({
      id: "focus-best-day",
      text: `Your best focus day this week: ${formatLocalDate(best.date, "weekdayLong")}, with ${formatMinutes(best.minutes)}.`,
    })
  }

  // Longest habit streak going.
  const streak = [...input.habitStreaks].sort((x, y) => y.streak - x.streak)[0]
  if (streak && streak.streak >= 3) {
    insights.push({
      id: "habit-streak",
      text: `Your longest streak going: ${streak.name}, ${streak.streak} days. Keep it growing!`,
    })
  }

  return insights
}
