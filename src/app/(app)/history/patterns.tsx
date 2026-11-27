import { Sparkles } from "lucide-react"

import { DashboardCard } from "@/components/layout/dashboard-card"
import type { Day } from "@/features/days/logic"
import { dailyMinutes } from "@/features/focus/logic"
import { getFocusOverview } from "@/features/focus/queries"
import { currentStreak } from "@/features/habits/logic"
import { getHabits } from "@/features/habits/queries"
import { buildInsights } from "@/features/today/insights"
import { getWorkoutDays } from "@/features/workouts/queries"

/**
 * "Your patterns": a few observations from recent weeks (reads only).
 * `days` are the closed days History already loaded.
 */
export async function Patterns({ days }: { days: Day[] }) {
  const [{ logged }, focus, { today, habits }] = await Promise.all([
    getWorkoutDays(),
    getFocusOverview(),
    getHabits(),
  ])

  const insights = buildInsights({
    moods: days.flatMap((d) =>
      d.mood === null ? [] : [{ date: d.local_date, mood: d.mood }],
    ),
    workoutDays: logged.map((w) => w.local_date),
    focus: dailyMinutes(focus.sessions, focus.today, focus.timezone, focus.now),
    habitStreaks: habits.map((h) => ({
      name: h.name,
      streak: currentStreak(h, new Set<string>(h.done), today),
    })),
  })
  if (insights.length === 0) return null

  return (
    <DashboardCard
      title="Your patterns"
      icon={Sparkles}
      accent="lavender"
      className="mb-6"
    >
      <ul aria-label="Your patterns" className="grid gap-2 text-sm">
        {insights.map((insight) => (
          <li key={insight.id} className="flex gap-2">
            <span aria-hidden="true" className="text-primary">
              •
            </span>
            {insight.text}
          </li>
        ))}
      </ul>
    </DashboardCard>
  )
}
