import { Sprout } from "lucide-react"
import Link from "next/link"

import { DashboardCard } from "@/components/layout/dashboard-card"
import { cn } from "@/lib/utils"

import {
  GARDEN_WINDOW_DAYS,
  gardenStage,
  weekDots,
  type DotState,
} from "../logic"
import { getGarden } from "../queries"
import { GardenPlant } from "./garden-plant"

const DOT: Record<DotState, { className: string; words: string }> = {
  active: { className: "bg-primary border-primary", words: "active" },
  today: {
    className: "border-primary border-dashed bg-transparent",
    words: "today, still open",
  },
  quiet: { className: "border-input bg-transparent", words: "quiet" },
  future: { className: "border-border bg-muted", words: "still to come" },
}

/** Today's growth garden: it grows with every active day and never wilts. */
export async function GardenCard() {
  const { today, activeDays, active } = await getGarden()
  const garden = gardenStage(activeDays)
  const week = weekDots(today, active)

  return (
    <DashboardCard
      title="Your garden"
      icon={Sprout}
      accent="sage"
      action={
        <Link
          href="/report"
          className="text-xs font-medium text-primary underline-offset-4 hover:underline"
        >
          Bloom report
        </Link>
      }
    >
      <div className="flex items-center gap-3">
        <GardenPlant level={garden.level} className="size-24" />
        <div className="grid min-w-0 gap-1">
          <p className="font-semibold">{garden.label}</p>
          <p className="text-sm text-muted-foreground">{garden.message}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {activeDays} active {activeDays === 1 ? "day" : "days"} in the last{" "}
            {GARDEN_WINDOW_DAYS}
            {garden.toNext != null && ` · ${garden.toNext} more to grow`}
          </p>
        </div>
      </div>
      <ol aria-label="This week" className="grid grid-cols-7 gap-1 text-center">
        {week.map((day) => (
          <li key={day.date} className="grid justify-items-center gap-1">
            <span
              aria-hidden="true"
              className={cn(
                "size-4 rounded-full border-2",
                DOT[day.state].className,
              )}
            />
            <span className="text-[0.7rem] text-muted-foreground">
              {day.label}
              <span className="sr-only">: {DOT[day.state].words}</span>
            </span>
          </li>
        ))}
      </ol>
    </DashboardCard>
  )
}
