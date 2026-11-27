import { describe, expect, it } from "vitest"

import {
  appendTranscript,
  DICTATION_LANGUAGES,
  learnerLanguages,
} from "@/features/journal/dictation"

describe("appendTranscript", () => {
  it("adds spoken words with one space between", () => {
    expect(appendTranscript("", " Hola ", 100)).toBe("Hola")
    expect(appendTranscript("Hola", "me llamo Ama", 100)).toBe(
      "Hola me llamo Ama",
    )
    expect(appendTranscript("Today.\n", "It rained", 100)).toBe(
      "Today.\nIt rained",
    )
    expect(appendTranscript("Ends with space ", "next", 100)).toBe(
      "Ends with space next",
    )
  })

  it("ignores empty phrases and keeps within the limit", () => {
    expect(appendTranscript("Hello", "   ", 100)).toBe("Hello")
    expect(appendTranscript("12345", "67890", 8)).toBe("12345 67")
  })
})

describe("learnerLanguages", () => {
  it("matches language names, ignoring case and region", () => {
    expect(learnerLanguages(["spanish", "Sinhala"]).map((l) => l.code)).toEqual(
      ["es-ES", "es-MX", "si-LK"],
    )
    expect(learnerLanguages(["Klingon"])).toEqual([])
  })

  it("has unique language codes", () => {
    const codes = DICTATION_LANGUAGES.map((l) => l.code)
    expect(new Set(codes).size).toBe(codes.length)
  })
})
