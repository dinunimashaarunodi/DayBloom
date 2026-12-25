"use client"

import { useEffect, useRef, useState, useTransition } from "react"

import { writeMonthReflection } from "../actions"
import type { MonthReflection as Reflection } from "../reflection"

/**
 * The month's reflection, shown inside the Bloom report's banner. When AI
 * helpers are on and there's none yet (or this month's is from an earlier
 * day), it's written quietly in the background: no buttons, no extra card.
 * If writing fails, nothing is shown.
 */
export function MonthReflection({
  month,
  initial,
  refresh,
}: {
  /** The first of the month, "YYYY-MM-01". */
  month: string
  initial: Reflection | null
  /** Write a new one on view (none yet, or this month's is out of date). */
  refresh: boolean
}) {
  const [reflection, setReflection] = useState(initial)
  const [pending, startTransition] = useTransition()
  const asked = useRef(false)

  useEffect(() => {
    if (!refresh || asked.current) return
    asked.current = true
    startTransition(async () => {
      try {
        const result = await writeMonthReflection(month)
        if ("reflection" in result) setReflection(result.reflection)
      } catch {
        // Offline or unavailable: keep what's there.
      }
    })
  }, [month, refresh])

  if (!reflection) {
    return pending ? (
      <p className="text-sm text-white/80 motion-safe:animate-pulse">
        Writing a few words about your month…
      </p>
    ) : null
  }
  return (
    <div className="grid gap-1 border-t border-white/20 pt-2 text-sm text-white/90">
      <p>{reflection.reflection}</p>
      {reflection.suggestion && (
        <p className="text-white/80">
          <span className="font-medium text-white">Next:</span>{" "}
          {reflection.suggestion}
        </p>
      )}
    </div>
  )
}
