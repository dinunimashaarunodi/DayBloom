"use client"

import { TriangleAlert } from "lucide-react"
import { useActionState } from "react"

import { SelectField } from "@/components/form/form-field"
import { FormMessage } from "@/components/form/form-message"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { idleState } from "@/lib/action-state"

import { saveReminderSettings } from "../actions"
import { DAILY_LIMITS, inQuietHours } from "../logic"
import type { ReminderSettings } from "../queries"

const REMINDERS = [
  {
    key: "morning",
    label: "Morning plan",
    hint: "How many tasks you have planned for the day.",
  },
  {
    key: "evening",
    label: "Evening reflection",
    hint: "An invitation to reflect, only if you haven't yet that day.",
  },
  {
    key: "habits",
    label: "Habits left today",
    hint: "Which habits are still open, only if there are any.",
  },
  {
    key: "review",
    label: "Flashcards due",
    hint: "When words are ready to review in Languages.",
  },
  {
    key: "weekly",
    label: "Weekly recap (Sundays)",
    hint: "What you did this week, to celebrate it.",
  },
] as const

/** Which reminders to send, and when (in the user's own timezone). */
export function ReminderForm({
  settings,
  timezone,
}: {
  settings: ReminderSettings
  timezone: string
}) {
  const [state, formAction, pending] = useActionState(
    saveReminderSettings,
    idleState,
  )
  const values = state.values
  const errors = state.fieldErrors ?? {}
  // Saved reminders that quiet hours would silence.
  const quietClashes = REMINDERS.filter(
    ({ key }) =>
      settings[`${key}_enabled`] &&
      inQuietHours(
        settings[`${key}_time`],
        settings.quiet_start,
        settings.quiet_end,
      ),
  ).map(({ label }) => label)

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      {REMINDERS.map(({ key, label, hint }) => {
        const enabled = `${key}Enabled` as const
        const time = `${key}Time` as const
        return (
          <fieldset key={key} className="grid gap-2 rounded-xl border p-3">
            <legend className="sr-only">{label}</legend>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id={enabled}
                  name={enabled}
                  className="mt-0.5 size-5 shrink-0 accent-primary"
                  defaultChecked={
                    values
                      ? values[enabled] === "on"
                      : settings[`${key}_enabled`]
                  }
                />
                <div className="grid gap-0.5">
                  <Label htmlFor={enabled}>{label}</Label>
                  <p className="text-xs text-muted-foreground">{hint}</p>
                </div>
              </div>
              <div className="grid gap-1 max-sm:pl-8">
                <Label htmlFor={time} className="sr-only">
                  {label} time
                </Label>
                <Input
                  id={time}
                  name={time}
                  type="time"
                  className="h-10 w-36 md:h-9"
                  defaultValue={values?.[time] ?? settings[`${key}_time`]}
                  aria-invalid={errors[time] ? true : undefined}
                />
              </div>
            </div>
            {errors[time] && (
              <p className="text-sm text-destructive">{errors[time][0]}</p>
            )}
          </fieldset>
        )
      })}
      <fieldset className="grid gap-3 rounded-xl border p-3">
        <legend className="px-1 text-sm font-medium">Keep it calm</legend>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            name="paused"
            className="mt-0.5 size-5 shrink-0 accent-primary"
            defaultChecked={values ? values.paused === "on" : settings.paused}
          />
          <span className="grid gap-0.5">
            <span className="text-sm font-medium">Pause all reminders</span>
            <span className="text-xs text-muted-foreground">
              Your times are kept for when you turn them back on.
            </span>
          </span>
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1">
            <Label htmlFor="quietStart">Quiet from</Label>
            <Input
              id="quietStart"
              name="quietStart"
              type="time"
              className="h-10 w-36 md:h-9"
              defaultValue={values?.quietStart ?? settings.quiet_start ?? ""}
              aria-invalid={errors.quietStart ? true : undefined}
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="quietEnd">until</Label>
            <Input
              id="quietEnd"
              name="quietEnd"
              type="time"
              className="h-10 w-36 md:h-9"
              defaultValue={values?.quietEnd ?? settings.quiet_end ?? ""}
              aria-invalid={errors.quietEnd ? true : undefined}
            />
          </div>
          <SelectField
            name="dailyLimit"
            label="At most, per day"
            className="w-32"
            defaultValue={values?.dailyLimit ?? String(settings.daily_limit)}
            errors={errors.dailyLimit}
          >
            {DAILY_LIMITS.map((n) => (
              <option key={n} value={String(n)}>
                {n} reminder{n === 1 ? "" : "s"}
              </option>
            ))}
          </SelectField>
        </div>
        {(errors.quietStart ?? errors.quietEnd) && (
          <p className="text-sm text-destructive">
            {(errors.quietStart ?? errors.quietEnd)![0]}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          No reminders during quiet hours (they can run past midnight, e.g.
          22:00 until 07:00). Leave both empty for none.
        </p>
        {quietClashes.length > 0 && (
          <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
            <TriangleAlert
              className="mt-0.5 size-4 shrink-0 text-warning"
              aria-hidden="true"
            />
            {quietClashes.join(" and ")} falls in your quiet hours, so it
            won&apos;t be sent.
          </p>
        )}
      </fieldset>
      <p className="text-xs text-muted-foreground">
        Times are in your timezone ({timezone}). Reminders are sent within a few
        minutes of the time you choose.
      </p>
      <Button
        type="submit"
        className="h-10 justify-self-start px-4"
        disabled={pending}
      >
        {pending ? "Saving…" : "Save reminder settings"}
      </Button>
    </form>
  )
}
