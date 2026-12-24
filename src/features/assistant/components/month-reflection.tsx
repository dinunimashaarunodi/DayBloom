"use client"

import { Feather, RefreshCw, Trash2 } from "lucide-react"
import { useState, useTransition } from "react"

import { DashboardCard } from "@/components/layout/dashboard-card"
import { Button } from "@/components/ui/button"

import { deleteMonthReflection, writeMonthReflection } from "../actions"
import type { MonthReflection as Reflection } from "../reflection"

const OFFLINE = "You seem to be offline. Please try again."

/**
 * The month's reflection on the Bloom report. Written by Claude from the
 * month's numbers when the person asks; saved, and can be rewritten or removed.
 */
export function MonthReflection({
  month,
  initial,
  canWrite,
}: {
  /** The first of the month, "YYYY-MM-01". */
  month: string
  initial: Reflection | null
  /** AI helpers are on (a saved reflection still shows when they're off). */
  canWrite: boolean
}) {
  const [reflection, setReflection] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function write() {
    setError(null)
    startTransition(async () => {
      try {
        const result = await writeMonthReflection(month)
        if ("error" in result) setError(result.error)
        else setReflection(result.reflection)
      } catch {
        setError(OFFLINE)
      }
    })
  }

  function remove() {
    setError(null)
    startTransition(async () => {
      try {
        const result = await deleteMonthReflection(month)
        if (result.error) setError(result.error)
        else setReflection(null)
      } catch {
        setError(OFFLINE)
      }
    })
  }

  return (
    <DashboardCard title="Your month, in words" icon={Feather} accent="rose">
      {reflection ? (
        <div className="grid animate-in gap-2 duration-300 fade-in">
          <p className="leading-relaxed">{reflection.reflection}</p>
          {reflection.suggestion && (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">
                For the weeks ahead:
              </span>{" "}
              {reflection.suggestion}
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Get a short, kind reflection on this month and one idea for the weeks
          ahead.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {canWrite && (
          <Button
            type="button"
            variant={reflection ? "outline" : "default"}
            onClick={write}
            disabled={pending}
            className="h-9"
          >
            {reflection ? (
              <RefreshCw aria-hidden="true" />
            ) : (
              <Feather aria-hidden="true" />
            )}
            {pending
              ? "Writing…"
              : reflection
                ? "Write it again"
                : "Write my reflection"}
          </Button>
        )}
        {reflection && (
          <Button
            type="button"
            variant="ghost"
            onClick={remove}
            disabled={pending}
            className="h-9"
          >
            <Trash2 aria-hidden="true" />
            Remove
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Written by Claude, an AI by Anthropic, from this month&apos;s numbers
        only. Your journal and task titles aren&apos;t sent.
      </p>
    </DashboardCard>
  )
}
