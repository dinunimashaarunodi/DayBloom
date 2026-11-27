import { describe, expect, it } from "vitest"

import { buildInsights } from "@/features/today/insights"
import {
  buildSuggestions,
  MAX_SUGGESTIONS,
  type SuggestionInput,
} from "@/features/today/suggestions"
import { addDays, type LocalDate } from "@/lib/dates/local-date"

const d = (value: string) => value as LocalDate
// Tuesday 24 November 2026.
const TUE = d("2026-11-24")

const empty: SuggestionInput = {
  today: TUE,
  workoutDays: [],
  goals: [],
  budgets: [],
  openTasks: [],
  wordsDue: [],
  habits: [],
  lastJournal: null,
  lastFocus: null,
}
const ids = (input: Partial<SuggestionInput>) =>
  buildSuggestions({ ...empty, ...input }).map((s) => s.id)

describe("buildSuggestions", () => {
  it("suggests nothing without data", () => {
    expect(ids({})).toEqual([])
  })

  it("cheers on a habit one check-in from a milestone", () => {
    const [idea] = buildSuggestions({
      ...empty,
      habits: [
        { name: "Read", streak: 6, doneToday: false },
        { name: "Run", streak: 3, doneToday: false },
      ],
    })
    expect(idea).toMatchObject({
      kind: "streak",
      text: "One more check-in for a 7-day streak on Read!",
      href: "/habits",
    })
    expect(
      ids({ habits: [{ name: "Read", streak: 6, doneToday: true }] }),
    ).toEqual([])
  })

  it("offers a smaller step for a task that keeps moving", () => {
    const [idea] = buildSuggestions({
      ...empty,
      openTasks: [
        { id: "a", title: "Tidy garage", times_moved: 2 },
        { id: "b", title: "Write report", times_moved: 4 },
        { id: "c", title: "Call bank", times_moved: 1 },
      ],
    })
    expect(idea).toMatchObject({
      id: "moved:b",
      text: '"Write report" has moved 4 times. Would a smaller first step help?',
      href: "/tasks/b",
    })
  })

  it("spots a usual workout day, unless already done today", () => {
    const usual = [addDays(TUE, -7), addDays(TUE, -14)]
    expect(buildSuggestions({ ...empty, workoutDays: usual })[0]?.text).toBe(
      "You often move on Tuesdays. Fancy a short session today?",
    )
    expect(ids({ workoutDays: [...usual, TUE] })).toEqual([])
    expect(ids({ workoutDays: [addDays(TUE, -7)] })).toEqual([])
  })

  it("mentions the tightest budget at 80% or more", () => {
    const [idea] = buildSuggestions({
      ...empty,
      budgets: [
        { name: "Food", spent: 8500, limit: 10000 },
        { name: "Fun", spent: 5000, limit: 10000 },
      ],
    })
    expect(idea?.text).toBe("Food is at 85% of its budget this month.")
    expect(
      buildSuggestions({
        ...empty,
        budgets: [{ name: "Food", spent: 12000, limit: 10000 }],
      })[0]?.text,
    ).toBe(
      "Food is over its budget this month. A quick look can help plan the rest.",
    )
  })

  it("points to words due and goals without a next step", () => {
    expect(
      buildSuggestions({
        ...empty,
        wordsDue: [{ languageId: "l1", name: "Spanish", due: 8 }],
      })[0],
    ).toMatchObject({
      text: "8 Spanish words are ready to review.",
      href: "/languages/l1/review",
    })
    const goal = (milestones: { done: boolean }[]) => ({
      id: "g",
      title: "Run a 10K",
      status: "active",
      milestones,
    })
    expect(buildSuggestions({ ...empty, goals: [goal([])] })[0]?.text).toBe(
      '"Run a 10K" has no next step yet. What\'s one small milestone?',
    )
    expect(
      buildSuggestions({ ...empty, goals: [goal([{ done: true }])] })[0]?.cta,
    ).toBe("Open goal")
    expect(ids({ goals: [goal([{ done: false }])] })).toEqual([])
  })

  it("only nudges journal and focus for people who used them", () => {
    expect(ids({ lastJournal: addDays(TUE, -8) })).toEqual(["journal"])
    expect(ids({ lastJournal: addDays(TUE, -2) })).toEqual([])
    expect(ids({ lastFocus: addDays(TUE, -7) })).toEqual(["focus"])
  })

  it(`shows at most ${MAX_SUGGESTIONS}, most useful first`, () => {
    expect(
      ids({
        habits: [{ name: "Read", streak: 29, doneToday: false }],
        openTasks: [{ id: "t", title: "X", times_moved: 3 }],
        workoutDays: [addDays(TUE, -7), addDays(TUE, -21)],
        budgets: [{ name: "Food", spent: 9000, limit: 10000 }],
        lastJournal: addDays(TUE, -30),
      }),
    ).toEqual(["streak:Read", "moved:t", "workout"])
  })
})

describe("buildInsights", () => {
  const moods = (dates: string[], mood: number) =>
    dates.map((date) => ({ date: d(date), mood }))

  it("shares an encouraging mood pattern with enough days", () => {
    const active = ["2026-11-02", "2026-11-04", "2026-11-06"]
    const rest = ["2026-11-03", "2026-11-05", "2026-11-07"]
    const input = {
      moods: [...moods(active, 4), ...moods(rest, 3)],
      workoutDays: active.map(d),
      focus: [],
      habitStreaks: [],
    }
    expect(buildInsights(input)).toEqual([
      {
        id: "mood-workouts",
        text: "Your mood tends to be higher on days you move (4.0 vs 3.0 out of 5).",
      },
    ])
    // Lower on workout days: not shared (never discouraging).
    expect(
      buildInsights({
        ...input,
        moods: [...moods(active, 3), ...moods(rest, 4)],
      }),
    ).toEqual([])
    // Too few days: not shared.
    expect(buildInsights({ ...input, moods: moods(active, 5) })).toEqual([])
  })

  it("names the best focus day and the longest streak", () => {
    expect(
      buildInsights({
        moods: [],
        workoutDays: [],
        focus: [
          { date: d("2026-11-23"), minutes: 25 },
          { date: d("2026-11-24"), minutes: 90 },
        ],
        habitStreaks: [
          { name: "Read", streak: 12 },
          { name: "Run", streak: 2 },
        ],
      }).map((i) => i.text),
    ).toEqual([
      "Your best focus day this week: Tuesday, with 1 h 30 min.",
      "Your longest streak going: Read, 12 days. Keep it growing!",
    ])
  })
})
