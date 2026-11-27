"use client"

import {
  BookOpen,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Languages,
  ListChecks,
  Repeat,
  Target,
  Timer,
  type LucideIcon,
} from "lucide-react"
import { useRef } from "react"

import { ACCENT_CHIP, type Accent } from "@/components/accent"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import type { ReportCard, ReportCardKind } from "../logic"

const LOOK: Record<ReportCardKind, { icon: LucideIcon; accent: Accent }> = {
  days: { icon: CalendarCheck, accent: "sage" },
  tasks: { icon: ListChecks, accent: "sage" },
  habits: { icon: Repeat, accent: "sage" },
  workouts: { icon: Dumbbell, accent: "mint" },
  focus: { icon: Timer, accent: "lavender" },
  journal: { icon: BookOpen, accent: "rose" },
  languages: { icon: Languages, accent: "lavender" },
  goals: { icon: Target, accent: "rose" },
}

/** The month's cards, one per screen on phones: swipe or use the arrows. */
export function ReportCarousel({
  cards,
  label,
}: {
  cards: ReportCard[]
  label: string
}) {
  const list = useRef<HTMLUListElement>(null)

  function scrollBy(direction: 1 | -1) {
    const el = list.current
    if (!el) return
    const card = el.querySelector("li")
    const step = card ? card.getBoundingClientRect().width + 12 : el.clientWidth
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    el.scrollBy({
      left: step * direction,
      behavior: reduce ? "auto" : "smooth",
    })
  }

  return (
    <div className="grid gap-3">
      <ul
        ref={list}
        aria-label={label}
        tabIndex={0}
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth rounded-2xl pb-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:scroll-auto"
      >
        {cards.map((card) => {
          const { icon: Icon, accent } = LOOK[card.kind]
          return (
            <li
              key={card.kind}
              className="grid w-[85%] shrink-0 snap-start content-start gap-3 surface p-5 sm:w-[calc(50%-0.375rem)] lg:w-[calc(33.333%-0.5rem)]"
            >
              <span
                className={cn(
                  "grid size-10 place-items-center rounded-xl",
                  ACCENT_CHIP[accent],
                )}
              >
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h3 className="text-sm font-semibold text-muted-foreground">
                {card.title}
              </h3>
              <p className="text-3xl font-semibold tracking-tight tabular-nums">
                {card.value}
              </p>
              <p className="text-sm text-muted-foreground">{card.detail}</p>
            </li>
          )
        })}
      </ul>
      {cards.length > 1 && (
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => scrollBy(-1)}
            aria-label="Previous card"
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => scrollBy(1)}
            aria-label="Next card"
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  )
}
