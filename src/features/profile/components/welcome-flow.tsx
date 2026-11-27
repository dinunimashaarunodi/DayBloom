"use client"

import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react"
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react"

import { FormMessage } from "@/components/form/form-message"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { idleState } from "@/lib/action-state"
import { cn } from "@/lib/utils"

import { completeWelcome, skipWelcome } from "../actions"
import { STARTER_HABITS } from "../schema"
import { AreaChoices } from "./area-choices"

const STEPS = [
  {
    title: "What would you like to grow?",
    hint: "Pick the areas you want to see. You can change this any time in Settings.",
  },
  {
    title: "Start with a small habit",
    hint: "Tiny habits are the easiest to keep. Pick any you like, or none.",
  },
  {
    title: "Gentle reminders",
    hint: "Optional nudges at times that suit you. Turn on notifications for this device in Settings later.",
  },
] as const

/** The one-time welcome: areas, starter habits and reminder times. */
export function WelcomeFlow({ name }: { name: string | null }) {
  const [state, formAction, pending] = useActionState(
    completeWelcome,
    idleState,
  )
  const [step, setStep] = useState(0)
  const [habitsShown, setHabitsShown] = useState(true)
  const [skipping, startSkip] = useTransition()
  const [skipError, setSkipError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)
  const busy = pending || skipping

  // Move focus to the new step's heading (not on first load).
  useEffect(() => {
    if (moved.current) heading.current?.focus()
    moved.current = true
  }, [step])

  function skip() {
    setSkipError(null)
    startSkip(async () => {
      try {
        const result = await skipWelcome()
        if (result?.error) setSkipError(result.error)
      } catch {
        setSkipError("You seem to be offline. Please try again.")
      }
    })
  }

  const last = step === STEPS.length - 1

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-primary">
          <Sparkles className="size-4" aria-hidden="true" />
          Welcome{name ? `, ${name}` : ""}!
        </p>
        <p className="text-sm text-muted-foreground">
          Three quick choices and your DayBloom is ready.
        </p>
        <ol aria-label="Steps" className="flex gap-1.5">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              aria-current={i === step ? "step" : undefined}
              className={cn(
                "h-1.5 flex-1 rounded-full bg-muted transition-colors duration-300",
                i <= step && "bg-primary",
              )}
            >
              <span className="sr-only">
                Step {i + 1}: {s.title}
                {i < step ? " (done)" : ""}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <form
        action={formAction}
        className="grid gap-5"
        onChange={(event) => {
          const habits = event.currentTarget.querySelector<HTMLInputElement>(
            'input[name="shown"][value="habits"]',
          )
          setHabitsShown(habits?.checked ?? true)
        }}
      >
        <div className="grid gap-1">
          <p className="text-xs font-medium text-muted-foreground">
            Step {step + 1} of {STEPS.length}
          </p>
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-2xl font-semibold tracking-tight outline-none sm:text-3xl"
          >
            {STEPS[step]!.title}
          </h1>
          <p className="text-sm text-muted-foreground">{STEPS[step]!.hint}</p>
        </div>
        <FormMessage state={state} />

        {/* Every step stays in the form, so all answers are sent at the end. */}
        <div hidden={step !== 0}>
          <AreaChoices hidden={[]} legend="Show these areas" />
        </div>

        <div hidden={step !== 1}>
          {habitsShown ? (
            <fieldset className="grid gap-2">
              <legend className="sr-only">Starter habits</legend>
              {STARTER_HABITS.map((habit) => (
                <label
                  key={habit}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition-colors hover:bg-muted/60 has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
                >
                  <input
                    type="checkbox"
                    name="habits"
                    value={habit}
                    className="size-4 accent-primary"
                  />
                  {habit}
                </label>
              ))}
            </fieldset>
          ) : (
            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
              You&apos;ve chosen not to show Habits, so there&apos;s nothing to
              add here. Carry on to the next step.
            </p>
          )}
        </div>

        <div hidden={step !== 2} className="grid gap-3">
          {(
            [
              ["morning", "Morning plan", "08:00", "What's planned for today."],
              [
                "evening",
                "Evening reflection",
                "21:00",
                "A moment to look back on your day.",
              ],
            ] as const
          ).map(([key, label, time, hint]) => (
            <fieldset
              key={key}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"
            >
              <legend className="sr-only">{label}</legend>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  name={`${key}Enabled`}
                  className="mt-1 size-4 accent-primary"
                />
                <span className="grid gap-0.5">
                  <span className="text-sm font-medium">{label}</span>
                  <span className="text-xs text-muted-foreground">{hint}</span>
                </span>
              </label>
              <div className="flex items-center gap-2">
                <Label htmlFor={`welcome-${key}-time`} className="text-sm">
                  {label} time
                </Label>
                <Input
                  id={`welcome-${key}-time`}
                  type="time"
                  name={`${key}Time`}
                  defaultValue={time}
                  required
                  className="w-32"
                />
              </div>
            </fieldset>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {step > 0 ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setStep(step - 1)}
              disabled={busy}
            >
              <ArrowLeft aria-hidden="true" />
              Back
            </Button>
          ) : (
            <span />
          )}
          {last ? (
            // Separate keys: a reused element would turn "Next" into a submit
            // button mid-click and send the form early.
            <Button
              key="submit"
              type="submit"
              className="h-10 px-5"
              disabled={busy}
            >
              {pending ? "Setting up…" : "Start my day"}
            </Button>
          ) : (
            <Button
              key="next"
              type="button"
              className="h-10 px-5"
              onClick={() => setStep(step + 1)}
              disabled={busy}
            >
              Next
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </div>
      </form>

      <div className="grid justify-items-center gap-1 border-t pt-4 text-center">
        <Button
          type="button"
          variant="link"
          onClick={skip}
          disabled={busy}
          className="text-muted-foreground"
        >
          {skipping ? "Skipping…" : "Skip for now"}
        </Button>
        {skipError && (
          <p role="alert" className="text-sm text-destructive">
            {skipError}
          </p>
        )}
      </div>
    </div>
  )
}
