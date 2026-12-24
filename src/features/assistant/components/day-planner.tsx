"use client"

import { Check, Sparkles, X } from "lucide-react"
import { useState, useTransition } from "react"

import { Button } from "@/components/ui/button"

import { applyDayPlan, planMyDay } from "../actions"
import type { DayPlan } from "../plan"

const OFFLINE = "You seem to be offline. Please try again."

/**
 * "Plan my day" under Today's plan: Claude suggests an order for today's
 * tasks, and the person can use it or keep their own. It only reorders
 * today's tasks; it never moves one to another day.
 */
export function DayPlanner() {
  const [plan, setPlan] = useState<DayPlan | null>(null)
  const [message, setMessage] = useState<{
    tone: "error" | "success"
    text: string
  } | null>(null)
  const [pending, startTransition] = useTransition()

  function suggest() {
    setMessage(null)
    setPlan(null)
    startTransition(async () => {
      try {
        const result = await planMyDay()
        if ("error" in result) setMessage({ tone: "error", text: result.error })
        else setPlan(result.plan)
      } catch {
        setMessage({ tone: "error", text: OFFLINE })
      }
    })
  }

  function accept() {
    if (!plan) return
    startTransition(async () => {
      try {
        const result = await applyDayPlan(plan.steps.map((s) => s.id))
        if (result.error) {
          setMessage({ tone: "error", text: result.error })
          return
        }
        setPlan(null)
        setMessage({ tone: "success", text: "Your plan is in this order now." })
      } catch {
        setMessage({ tone: "error", text: OFFLINE })
      }
    })
  }

  return (
    <div className="grid gap-3">
      {!plan && (
        <Button
          type="button"
          variant="outline"
          onClick={suggest}
          disabled={pending}
          className="h-9 justify-self-start"
        >
          <Sparkles aria-hidden="true" />
          {pending ? "Planning…" : "Plan my day"}
        </Button>
      )}

      {plan && (
        <div
          role="group"
          aria-label="Suggested order"
          className="grid animate-in gap-3 rounded-xl border border-primary/40 bg-primary/5 p-3 duration-300 fade-in"
        >
          {plan.summary && <p className="text-sm">{plan.summary}</p>}
          <ol className="grid list-decimal gap-1.5 pl-5 text-sm">
            {plan.steps.map((step) => (
              <li key={step.id}>
                <span className="font-medium">{step.title}</span>
                {step.note && (
                  <span className="block text-xs text-muted-foreground">
                    {step.note}
                  </span>
                )}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={accept}
              disabled={pending}
              className="h-9"
            >
              <Check aria-hidden="true" />
              {pending ? "Saving…" : "Use this order"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setPlan(null)}
              disabled={pending}
              className="h-9"
            >
              <X aria-hidden="true" />
              Keep my order
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Suggested by Claude, an AI by Anthropic, from today&apos;s task
            titles, events and habits.
          </p>
        </div>
      )}

      {message && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={
            message.tone === "error"
              ? "text-sm text-destructive"
              : "text-sm text-muted-foreground"
          }
        >
          {message.text}
        </p>
      )}
    </div>
  )
}
