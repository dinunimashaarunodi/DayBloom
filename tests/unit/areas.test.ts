import { describe, expect, it } from "vitest"

import {
  areasSchema,
  hiddenFor,
  STARTER_HABITS,
  welcomeSchema,
} from "@/features/profile/schema"
import { buildSuggestions } from "@/features/today/suggestions"
import type { LocalDate } from "@/lib/dates/local-date"
import { isHiddenHref, MODULE_KEYS } from "@/lib/modules"

describe("areas", () => {
  it("hides every optional area that isn't shown", () => {
    expect(hiddenFor(["habits", "journal"])).toEqual(
      MODULE_KEYS.filter((k) => k !== "habits" && k !== "journal"),
    )
    expect(hiddenFor(MODULE_KEYS)).toEqual([])
  })

  it("accepts only known areas", () => {
    expect(areasSchema.safeParse({ shown: ["focus"] }).success).toBe(true)
    expect(areasSchema.safeParse({ shown: [] }).success).toBe(true)
    expect(areasSchema.safeParse({ shown: ["tasks"] }).success).toBe(false)
  })

  it("matches pages of a hidden area, and nothing else", () => {
    expect(isHiddenHref("/finance", ["finance"])).toBe(true)
    expect(isHiddenHref("/finance/budgets", ["finance"])).toBe(true)
    expect(isHiddenHref("/journal/new", ["journal"])).toBe(true)
    expect(isHiddenHref("/journal", ["finance"])).toBe(false)
    expect(isHiddenHref("/today", MODULE_KEYS)).toBe(false)
    expect(isHiddenHref("/goalsetting", ["goals"])).toBe(false)
  })
})

describe("welcomeSchema", () => {
  const base = {
    shown: [...MODULE_KEYS],
    habits: [STARTER_HABITS[0]],
    morningTime: "08:00",
    eveningTime: "21:00",
  }

  it("reads checkboxes and times", () => {
    expect(welcomeSchema.parse({ ...base, morningEnabled: "on" })).toEqual({
      ...base,
      morningEnabled: true,
      eveningEnabled: false,
    })
  })

  it("adds no starter habits when Habits is hidden", () => {
    expect(welcomeSchema.parse({ ...base, shown: ["journal"] }).habits).toEqual(
      [],
    )
  })

  it("refuses unknown habits and bad times", () => {
    expect(
      welcomeSchema.safeParse({ ...base, habits: ["Anything"] }).success,
    ).toBe(false)
    expect(
      welcomeSchema.safeParse({ ...base, morningTime: "25:00" }).success,
    ).toBe(false)
  })
})

describe("ideas and hidden areas", () => {
  it("leaves out ideas from hidden areas before picking the top ones", () => {
    const today = "2026-11-24" as LocalDate
    const input = {
      today,
      workoutDays: [],
      goals: [],
      budgets: [{ name: "Food", spent: 9000, limit: 10000 }],
      openTasks: [{ id: "t", title: "X", times_moved: 3 }],
      wordsDue: [{ languageId: "l", name: "Spanish", due: 4 }],
      habits: [{ name: "Read", streak: 6, doneToday: false }],
      lastJournal: null,
      lastFocus: null,
    }
    expect(buildSuggestions(input).map((s) => s.kind)).toEqual([
      "streak",
      "moved",
      "budget",
    ])
    expect(
      buildSuggestions({ ...input, hidden: ["habits", "finance"] }).map(
        (s) => s.kind,
      ),
    ).toEqual(["moved", "words"])
  })
})
