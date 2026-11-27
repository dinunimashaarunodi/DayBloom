import {
  addDays,
  addMonths,
  compareLocalDates,
  formatLocalDate,
  startOfMonth,
  startOfWeek,
  type LocalDate,
} from "@/lib/dates/local-date"
import { formatMinutes } from "@/lib/duration"

/** The garden grows with the active days in the last few weeks. */
export const GARDEN_WINDOW_DAYS = 28

export type GardenStage =
  "seed" | "sprout" | "seedling" | "budding" | "blooming"

const STAGES: {
  stage: GardenStage
  from: number
  label: string
  message: string
}[] = [
  {
    stage: "blooming",
    from: 18,
    label: "In full bloom",
    message: "Your garden is in full bloom. Look at everything you're growing!",
  },
  {
    stage: "budding",
    from: 10,
    label: "Budding",
    message: "Buds are forming. A few more active days and it blooms.",
  },
  {
    stage: "seedling",
    from: 4,
    label: "Growing",
    message: "Your seedling is growing leaves. Keep showing up for yourself.",
  },
  {
    stage: "sprout",
    from: 1,
    label: "Sprouting",
    message: "A little sprout! Every active day helps it grow.",
  },
  {
    stage: "seed",
    from: 0,
    label: "Ready to sprout",
    message:
      "Your seed is planted. Do any small thing today and watch it sprout.",
  },
]

/** The garden for a number of active days in the window. It never wilts. */
export function gardenStage(activeDays: number) {
  const found = STAGES.find((s) => activeDays >= s.from) ?? STAGES.at(-1)!
  const index = STAGES.length - 1 - STAGES.indexOf(found)
  const next = STAGES[STAGES.indexOf(found) - 1]
  return {
    stage: found.stage,
    /** 0 (seed) to 4 (blooming). */
    level: index,
    label: found.label,
    message: found.message,
    /** Active days still needed for the next stage, if any. */
    toNext: next ? next.from - activeDays : null,
  }
}

export type DotState = "active" | "today" | "quiet" | "future"

/** This week, Monday first, with what each day looks like in the garden. */
export function weekDots(today: LocalDate, active: ReadonlySet<string>) {
  const monday = startOfWeek(today)
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i)
    const order = compareLocalDates(date, today)
    const state: DotState = active.has(date)
      ? "active"
      : order === 0
        ? "today"
        : order > 0
          ? "future"
          : "quiet"
    return { date, label: formatLocalDate(date, "weekday"), state }
  })
}

/** The totals `my_month_report()` returns. */
export type MonthReport = {
  active_days: number
  tasks_done: number
  habit_checkins: number
  top_habit: string | null
  top_habit_checkins: number
  workouts: number
  workout_minutes: number
  focus_minutes: number
  journal_entries: number
  reflections: number
  average_mood: number | null
  words_learned: number
  practice_minutes: number
  goals_achieved: number
}

const COUNT_KEYS = [
  "active_days",
  "tasks_done",
  "habit_checkins",
  "top_habit_checkins",
  "workouts",
  "workout_minutes",
  "focus_minutes",
  "journal_entries",
  "reflections",
  "words_learned",
  "practice_minutes",
  "goals_achieved",
] as const

/** Reads the RPC's JSON defensively (missing numbers count as 0). */
export function parseMonthReport(raw: unknown): MonthReport {
  const value = (raw ?? {}) as Record<string, unknown>
  const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0)
  const report = Object.fromEntries(
    COUNT_KEYS.map((key) => [key, num(value[key])]),
  ) as Omit<MonthReport, "top_habit" | "average_mood">
  return {
    ...report,
    top_habit: typeof value.top_habit === "string" ? value.top_habit : null,
    average_mood:
      value.average_mood == null ? null : num(value.average_mood) || null,
  }
}

export type ReportCardKind =
  | "days"
  | "tasks"
  | "habits"
  | "workouts"
  | "focus"
  | "journal"
  | "languages"
  | "goals"

export type ReportCard = {
  kind: ReportCardKind
  title: string
  value: string
  detail: string
}

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`

/** The cards of a month's Bloom report: only what actually happened. */
export function reportCards(report: MonthReport): ReportCard[] {
  const cards: ReportCard[] = []
  if (report.active_days > 0)
    cards.push({
      kind: "days",
      title: "Days you showed up",
      value: String(report.active_days),
      detail: `${plural(report.active_days, "day")} with real progress. Each one helped your garden grow.`,
    })
  if (report.tasks_done > 0)
    cards.push({
      kind: "tasks",
      title: "Tasks done",
      value: String(report.tasks_done),
      detail: `You finished ${plural(report.tasks_done, "task")}. That's things moving forward.`,
    })
  if (report.habit_checkins > 0)
    cards.push({
      kind: "habits",
      title: "Habit check-ins",
      value: String(report.habit_checkins),
      detail: report.top_habit
        ? `Most often: ${report.top_habit}, ${plural(report.top_habit_checkins, "time")}.`
        : `${plural(report.habit_checkins, "check-in")} this month.`,
    })
  if (report.workouts > 0)
    cards.push({
      kind: "workouts",
      title: "Workouts",
      value: String(report.workouts),
      detail: `${formatMinutes(report.workout_minutes)} of moving your body.`,
    })
  if (report.focus_minutes > 0)
    cards.push({
      kind: "focus",
      title: "Focused time",
      value: formatMinutes(report.focus_minutes),
      detail: "Time you gave your full attention.",
    })
  if (report.journal_entries > 0 || report.reflections > 0) {
    const parts = [
      report.journal_entries > 0 &&
        plural(report.journal_entries, "journal entry", "journal entries"),
      report.reflections > 0 && plural(report.reflections, "day reflection"),
    ].filter(Boolean)
    cards.push({
      kind: "journal",
      title: "Reflection",
      value: String(report.journal_entries + report.reflections),
      detail:
        parts.join(" and ") +
        (report.average_mood != null
          ? `. Average mood ${report.average_mood.toFixed(1)} out of 5.`
          : "."),
    })
  }
  if (report.words_learned > 0 || report.practice_minutes > 0)
    cards.push({
      kind: "languages",
      title: "Languages",
      value:
        report.words_learned > 0
          ? plural(report.words_learned, "word")
          : formatMinutes(report.practice_minutes),
      detail: [
        report.words_learned > 0 &&
          `${plural(report.words_learned, "word")} learned`,
        report.practice_minutes > 0 &&
          `${formatMinutes(report.practice_minutes)} of practice`,
      ]
        .filter(Boolean)
        .join(", ")
        .replace(/^./, (c) => c.toUpperCase())
        .concat("."),
    })
  if (report.goals_achieved > 0)
    cards.push({
      kind: "goals",
      title: "Goals achieved",
      value: String(report.goals_achieved),
      detail: `${plural(report.goals_achieved, "goal")} reached. Wonderful!`,
    })
  return cards
}

/**
 * The month a `?month=YYYY-MM` value asks for: the first of that month, or
 * this month when it's missing, malformed or in the future.
 */
export function reportMonth(value: string | undefined, today: LocalDate) {
  const current = startOfMonth(today)
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return current
  const month = `${value}-01` as LocalDate
  return compareLocalDates(month, current) > 0 ? current : month
}

/** "2026-11" for links to a month's report. */
export function monthParam(month: LocalDate) {
  return month.slice(0, 7)
}

/** The months either side, with no "next" beyond this month. */
export function neighbourMonths(month: LocalDate, today: LocalDate) {
  const next = addMonths(month, 1)
  return {
    previous: addMonths(month, -1),
    next: compareLocalDates(next, startOfMonth(today)) > 0 ? null : next,
  }
}
