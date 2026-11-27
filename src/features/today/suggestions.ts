// Personal suggestions for Today ("Ideas for today"): small, kind nudges
// based only on the person's own data. Pure and unit-tested.
import {
  addDays,
  daysBetween,
  formatLocalDate,
  type LocalDate,
} from "@/lib/dates/local-date"
import type { ModuleKey } from "@/lib/modules"

export type SuggestionKind =
  | "workout"
  | "goal"
  | "budget"
  | "moved"
  | "words"
  | "streak"
  | "journal"
  | "focus"

/** The optional area each kind belongs to (tasks always show). */
const KIND_AREA: Record<SuggestionKind, ModuleKey | null> = {
  workout: "workouts",
  goal: "goals",
  budget: "finance",
  moved: null,
  words: "languages",
  streak: "habits",
  journal: "journal",
  focus: "focus",
}

/** Leaves out ideas from areas the person hid. */
function withoutHidden(
  ideas: Suggestion[],
  hidden: readonly ModuleKey[],
): Suggestion[] {
  return ideas.filter((idea) => {
    const area = KIND_AREA[idea.kind]
    return area === null || !hidden.includes(area)
  })
}

export type Suggestion = {
  /** Stable id, so "Not today" can hide it for the rest of the day. */
  id: string
  kind: SuggestionKind
  text: string
  cta: string
  href: string
}

export type SuggestionInput = {
  today: LocalDate
  /** Workout days of the last few weeks. */
  workoutDays: LocalDate[]
  goals: {
    id: string
    title: string
    status: string
    milestones: { done: boolean }[]
  }[]
  /** This month's budgets in the main currency (minor units). */
  budgets: { name: string; spent: number; limit: number }[]
  /** Unfinished tasks for today or earlier. */
  openTasks: { id: string; title: string; times_moved: number }[]
  /** Words due per language. */
  wordsDue: { languageId: string; name: string; due: number }[]
  /** Habits scheduled today: streak before today and whether it's done. */
  habits: { name: string; streak: number; doneToday: boolean }[]
  /** Last day with a journal entry / focus session (null = never). */
  lastJournal: LocalDate | null
  lastFocus: LocalDate | null
  /** Areas the person hid: no ideas from them. */
  hidden?: readonly ModuleKey[]
}

/** At most this many ideas at once: a few good ones beat a long list. */
export const MAX_SUGGESTIONS = 3

const STREAK_GOALS = [7, 30, 100, 365]

/**
 * Up to MAX_SUGGESTIONS ideas, most useful first. Each is specific, kind,
 * and has one action. Nothing is suggested without data to back it up.
 */
export function buildSuggestions(input: SuggestionInput): Suggestion[] {
  const { today } = input
  const ideas: Suggestion[] = []

  // 1. A habit one check-in away from a milestone.
  for (const habit of input.habits) {
    if (!habit.doneToday && STREAK_GOALS.includes(habit.streak + 1)) {
      ideas.push({
        id: `streak:${habit.name}`,
        kind: "streak",
        text: `One more check-in for a ${habit.streak + 1}-day streak on ${habit.name}!`,
        cta: "Check in",
        href: "/habits",
      })
      break
    }
  }

  // 2. A task that keeps moving: suggest a smaller step, never postponing.
  const moved = [...input.openTasks]
    .filter((t) => t.times_moved >= 2)
    .sort((a, b) => b.times_moved - a.times_moved)[0]
  if (moved) {
    ideas.push({
      id: `moved:${moved.id}`,
      kind: "moved",
      text: `"${moved.title}" has moved ${moved.times_moved} times. Would a smaller first step help?`,
      cta: "Break it down",
      href: `/tasks/${moved.id}`,
    })
  }

  // 3. A usual workout day (at least 2 of the last 4 same weekdays).
  const workedOutToday = input.workoutDays.includes(today)
  const sameWeekday = [7, 14, 21, 28].filter((n) =>
    input.workoutDays.includes(addDays(today, -n)),
  ).length
  if (!workedOutToday && sameWeekday >= 2) {
    const weekday = formatLocalDate(today, "weekdayLong")
    ideas.push({
      id: "workout",
      kind: "workout",
      text: `You often move on ${weekday}s. Fancy a short session today?`,
      cta: "Log a workout",
      href: "/workouts",
    })
  }

  // 4. A budget at 80% or more this month.
  const tight = [...input.budgets]
    .filter((b) => b.limit > 0 && b.spent / b.limit >= 0.8)
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)[0]
  if (tight) {
    const percent = Math.round((tight.spent / tight.limit) * 100)
    ideas.push({
      id: `budget:${tight.name}`,
      kind: "budget",
      text:
        tight.spent > tight.limit
          ? `${tight.name} is over its budget this month. A quick look can help plan the rest.`
          : `${tight.name} is at ${percent}% of its budget this month.`,
      cta: "See budgets",
      href: "/finance/budgets",
    })
  }

  // 5. Words ready to review.
  const words = [...input.wordsDue]
    .filter((w) => w.due > 0)
    .sort((a, b) => b.due - a.due)[0]
  if (words) {
    ideas.push({
      id: `words:${words.languageId}`,
      kind: "words",
      text: `${words.due} ${words.name} word${words.due === 1 ? " is" : "s are"} ready to review.`,
      cta: "Review",
      href: `/languages/${words.languageId}/review`,
    })
  }

  // 6. An active goal without a next step (no milestones, or all done).
  const goal = input.goals.find(
    (g) => g.status === "active" && g.milestones.every((m) => m.done),
  )
  if (goal) {
    const allDone = goal.milestones.length > 0
    ideas.push({
      id: `goal:${goal.id}`,
      kind: "goal",
      text: allDone
        ? `Every milestone of "${goal.title}" is done. Ready to celebrate?`
        : `"${goal.title}" has no next step yet. What's one small milestone?`,
      cta: allDone ? "Open goal" : "Add a step",
      href: `/goals/${goal.id}`,
    })
  }

  // 7. Journal or focus, for people who used them but haven't lately.
  if (input.lastJournal && daysBetween(input.lastJournal, today) >= 7) {
    ideas.push({
      id: "journal",
      kind: "journal",
      text: "A few lines in your journal can help you notice the good moments.",
      cta: "Write",
      href: "/journal/new",
    })
  }
  if (input.lastFocus && daysBetween(input.lastFocus, today) >= 7) {
    ideas.push({
      id: "focus",
      kind: "focus",
      text: "A 25-minute focus session is a lovely way to make progress.",
      cta: "Start focus",
      href: "/focus",
    })
  }

  return withoutHidden(ideas, input.hidden ?? []).slice(0, MAX_SUGGESTIONS)
}
