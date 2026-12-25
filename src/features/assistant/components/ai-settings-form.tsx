"use client"

import { useActionState } from "react"

import { FormMessage } from "@/components/form/form-message"
import { Button } from "@/components/ui/button"
import { idleState } from "@/lib/action-state"

import { saveAiSettings } from "../actions"

/** Settings → AI helpers: one opt-in switch, with plain words on what's sent. */
export function AiSettingsForm({
  enabled,
  configured,
  usedToday,
  limit,
}: {
  enabled: boolean
  configured: boolean
  usedToday: number
  limit: number
}) {
  const [state, formAction, pending] = useActionState(saveAiSettings, idleState)
  return (
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <label className="flex items-start gap-3 rounded-xl border p-3">
        <input
          type="checkbox"
          name="aiEnabled"
          defaultChecked={enabled}
          className="mt-1 size-4 accent-primary"
        />
        <span className="grid gap-1">
          <span className="text-sm font-medium">Turn on AI helpers</span>
          <span className="text-xs text-muted-foreground">
            Adds Bloom, a small assistant button on every page. Say “Hey Bloom”
            (hands-free), tap the mic or type: it adds tasks, expenses, workouts
            and journal notes, ticks things off and plans your day, with Undo
            for each. It never deletes or postpones anything. It uses Gemini, an
            AI made by Google, which gets your request and the names of your
            tasks, habits, categories and languages. DayBloom uses Google&apos;s
            free plan, so Google may use what&apos;s sent to improve its
            products (see the privacy notice).
          </span>
        </span>
      </label>
      {!configured && (
        <p className="text-sm text-warning">
          AI helpers aren&apos;t available on this server yet.
        </p>
      )}
      {enabled && (
        <p className="text-sm text-muted-foreground tabular-nums">
          Used today: {usedToday} of {limit} requests. They reset at midnight.
        </p>
      )}
      <Button
        type="submit"
        className="h-10 justify-self-start px-4"
        disabled={pending}
      >
        {pending ? "Saving…" : "Save AI settings"}
      </Button>
    </form>
  )
}
