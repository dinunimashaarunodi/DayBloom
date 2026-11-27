"use client"

import {
  ArrowRight,
  BookOpen,
  Dumbbell,
  Flame,
  Lightbulb,
  NotebookPen,
  Scissors,
  Target,
  Timer,
  Wallet,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { useSyncExternalStore } from "react"

import { ACCENT_CHIP, type Accent } from "@/components/accent"
import { DashboardCard } from "@/components/layout/dashboard-card"
import { cn } from "@/lib/utils"

import type { Suggestion, SuggestionKind } from "../suggestions"

const LOOK: Record<SuggestionKind, { icon: LucideIcon; accent: Accent }> = {
  streak: { icon: Flame, accent: "sage" },
  moved: { icon: Scissors, accent: "sage" },
  workout: { icon: Dumbbell, accent: "mint" },
  budget: { icon: Wallet, accent: "peach" },
  words: { icon: BookOpen, accent: "lavender" },
  goal: { icon: Target, accent: "sage" },
  journal: { icon: NotebookPen, accent: "rose" },
  focus: { icon: Timer, accent: "lavender" },
}

// Hidden ideas are kept per day on this device ("Not today").
const listeners = new Set<() => void>()
const NONE = ""
function storageKey(day: string) {
  return `daybloom-ideas-hidden:${day}`
}
function readHidden(day: string): string {
  try {
    return localStorage.getItem(storageKey(day)) ?? NONE
  } catch {
    return NONE
  }
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Today's ideas, each with one action and a "Not today" button. */
export function IdeasList({
  ideas,
  today,
}: {
  ideas: Suggestion[]
  today: string
}) {
  const hiddenRaw = useSyncExternalStore(
    subscribe,
    () => readHidden(today),
    () => NONE,
  )
  const hidden = new Set(hiddenRaw.split("|").filter(Boolean))
  const shown = ideas.filter((idea) => !hidden.has(idea.id))

  function hide(id: string) {
    try {
      localStorage.setItem(storageKey(today), [...hidden, id].join("|"))
    } catch {
      // Not remembered: it may show again on reload.
    }
    listeners.forEach((listener) => listener())
  }

  if (shown.length === 0) return null

  return (
    <DashboardCard title="Ideas for today" icon={Lightbulb} accent="sage">
      <ul aria-label="Ideas for today" className="grid gap-2">
        {shown.map((idea) => {
          const { icon: Icon, accent } = LOOK[idea.kind]
          return (
            <li
              key={idea.id}
              className="flex animate-in flex-wrap items-center gap-3 rounded-xl border p-3 duration-300 fade-in sm:flex-nowrap"
            >
              <span
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-xl",
                  ACCENT_CHIP[accent],
                )}
              >
                <Icon className="size-4.5" aria-hidden="true" />
              </span>
              <p className="min-w-0 flex-1 basis-48 text-sm">{idea.text}</p>
              <div className="flex shrink-0 items-center gap-1">
                <Link
                  href={idea.href}
                  className="inline-flex h-9 items-center gap-1 rounded-lg px-3 text-sm font-medium text-primary outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {idea.cta}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => hide(idea.id)}
                  className="h-9 rounded-lg px-2 text-xs text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                  aria-label={`Not today: ${idea.text}`}
                >
                  Not today
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </DashboardCard>
  )
}
