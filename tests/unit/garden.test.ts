import { describe, expect, it } from "vitest"

import {
  gardenStage,
  monthParam,
  neighbourMonths,
  parseMonthReport,
  reportCards,
  reportMonth,
  weekDots,
} from "@/features/garden/logic"
import type { LocalDate } from "@/lib/dates/local-date"

const d = (value: string) => value as LocalDate
// Wednesday 25 November 2026.
const WED = d("2026-11-25")

describe("gardenStage", () => {
  it("grows through five stages and never wilts", () => {
    expect(
      [0, 1, 3, 4, 9, 10, 17, 18, 28].map((n) => gardenStage(n).stage),
    ).toEqual([
      "seed",
      "sprout",
      "sprout",
      "seedling",
      "seedling",
      "budding",
      "budding",
      "blooming",
      "blooming",
    ])
    expect(gardenStage(0).level).toBe(0)
    expect(gardenStage(20).level).toBe(4)
  })

  it("says how many active days the next stage needs", () => {
    expect(gardenStage(0).toNext).toBe(1)
    expect(gardenStage(6).toNext).toBe(4)
    expect(gardenStage(25).toNext).toBeNull()
  })
})

describe("weekDots", () => {
  it("shows Monday to Sunday: active, open today, quiet and to come", () => {
    const dots = weekDots(WED, new Set(["2026-11-23"]))
    expect(dots.map((dot) => [dot.label, dot.state])).toEqual([
      ["Mon", "active"],
      ["Tue", "quiet"],
      ["Wed", "today"],
      ["Thu", "future"],
      ["Fri", "future"],
      ["Sat", "future"],
      ["Sun", "future"],
    ])
    expect(weekDots(WED, new Set([WED]))[2]!.state).toBe("active")
  })
})

describe("Bloom report", () => {
  it("reads the RPC's JSON, treating anything missing as zero", () => {
    expect(parseMonthReport({ tasks_done: 3, average_mood: "3.5" })).toEqual(
      expect.objectContaining({
        tasks_done: 3,
        workouts: 0,
        top_habit: null,
        average_mood: 3.5,
      }),
    )
    expect(parseMonthReport(null).active_days).toBe(0)
  })

  it("only shows cards for what actually happened", () => {
    expect(reportCards(parseMonthReport({}))).toEqual([])
    const cards = reportCards(
      parseMonthReport({
        active_days: 12,
        tasks_done: 1,
        habit_checkins: 9,
        top_habit: "Read",
        top_habit_checkins: 6,
        workout_minutes: 0,
        focus_minutes: 95,
        journal_entries: 2,
        reflections: 1,
        average_mood: 4,
        words_learned: 0,
        practice_minutes: 30,
      }),
    )
    expect(cards.map((c) => [c.kind, c.value, c.detail])).toEqual([
      [
        "days",
        "12",
        "12 days with real progress. Each one helped your garden grow.",
      ],
      ["tasks", "1", "You finished 1 task. That's things moving forward."],
      ["habits", "9", "Most often: Read, 6 times."],
      ["focus", "1 h 35 min", "Time you gave your full attention."],
      [
        "journal",
        "3",
        "2 journal entries and 1 day reflection. Average mood 4.0 out of 5.",
      ],
      ["languages", "30 min", "30 min of practice."],
    ])
  })

  it("picks a valid past or current month from the URL", () => {
    expect(reportMonth(undefined, WED)).toBe("2026-11-01")
    expect(reportMonth("2026-09", WED)).toBe("2026-09-01")
    expect(reportMonth("2026-13", WED)).toBe("2026-11-01")
    expect(reportMonth("2027-01", WED)).toBe("2026-11-01")
    expect(reportMonth("nonsense", WED)).toBe("2026-11-01")
    expect(monthParam(d("2026-09-01"))).toBe("2026-09")
  })

  it("offers no month after this one", () => {
    expect(neighbourMonths(d("2026-11-01"), WED)).toEqual({
      previous: "2026-10-01",
      next: null,
    })
    expect(neighbourMonths(d("2026-01-01"), WED)).toEqual({
      previous: "2025-12-01",
      next: "2026-02-01",
    })
  })
})
