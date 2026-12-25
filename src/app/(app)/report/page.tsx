import { ChevronLeft, ChevronRight, Sprout } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/layout/page-header"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { MonthReflection } from "@/features/assistant/components/month-reflection"
import { getMonthReflection } from "@/features/assistant/queries"
import { GardenPlant } from "@/features/garden/components/garden-plant"
import { ReportCarousel } from "@/features/garden/components/report-carousel"
import {
  gardenStage,
  monthParam,
  neighbourMonths,
  reportCards,
  reportMonth,
} from "@/features/garden/logic"
import { getMonthReport } from "@/features/garden/queries"
import { getProfile } from "@/features/profile/queries"
import { getUserToday } from "@/features/tasks/queries"
import { isAiConfigured } from "@/lib/ai/gemini"
import {
  formatLocalDate,
  isSameMonth,
  toLocalDate,
} from "@/lib/dates/local-date"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Bloom report" }

export default function ReportPage({ searchParams }: PageProps<"/report">) {
  return (
    <>
      <PageHeader
        title="Bloom report"
        description="A look back at how your month grew."
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-3xl" />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </>
  )
}

async function Report({
  searchParams,
}: Pick<PageProps<"/report">, "searchParams">) {
  const { month: raw } = await searchParams
  const { today, timezone } = await getUserToday()
  const month = reportMonth(typeof raw === "string" ? raw : undefined, today)
  const [report, profile, saved] = await Promise.all([
    getMonthReport(month),
    getProfile(),
    getMonthReflection(month),
  ])
  const cards = reportCards(report)
  const { previous, next } = neighbourMonths(month, today)
  const name = formatLocalDate(month, "month")
  const current = isSameMonth(month, today)
  const garden = gardenStage(report.active_days)
  // AI reflection: written on view when there's none yet, or when this
  // month's was written on an earlier day.
  const showReflection = profile.aiEnabled && isAiConfigured()
  const refreshReflection =
    showReflection &&
    (!saved ||
      (current && toLocalDate(new Date(saved.writtenAt), timezone) < today))

  const navLink = cn(
    buttonVariants({ variant: "outline", size: "sm" }),
    "gap-1",
  )

  return (
    <div className="grid gap-6">
      <nav
        aria-label="Months"
        className="flex items-center justify-between gap-2"
      >
        <Link
          href={`/report?month=${monthParam(previous)}`}
          className={navLink}
          aria-label={`Previous month: ${formatLocalDate(previous, "month")}`}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">
            {formatLocalDate(previous, "month")}
          </span>
        </Link>
        <h2 className="text-center font-semibold">{name}</h2>
        {next ? (
          <Link
            href={`/report?month=${monthParam(next)}`}
            className={navLink}
            aria-label={`Next month: ${formatLocalDate(next, "month")}`}
          >
            <span className="hidden sm:inline">
              {formatLocalDate(next, "month")}
            </span>
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        ) : (
          <span className="w-9 sm:w-32" aria-hidden="true" />
        )}
      </nav>

      {cards.length === 0 ? (
        <EmptyState icon={Sprout} title={`Nothing grown in ${name} yet`}>
          {current
            ? "Tick off a task, check in a habit or write a few lines. Your report fills in as you go."
            : "There's no activity saved for this month."}
        </EmptyState>
      ) : (
        <>
          <section
            aria-label="Month in a sentence"
            className="flex animate-in items-center gap-4 overflow-hidden rounded-3xl bg-bloom p-5 text-white shadow-soft duration-500 fade-in sm:p-6"
          >
            <span className="grid shrink-0 place-items-center rounded-full bg-white/90 p-1">
              <GardenPlant
                level={garden.level}
                className="size-20 sm:size-24"
              />
            </span>
            <div className="grid gap-1">
              <p className="text-sm font-medium text-white/85">
                {current ? `${name} so far` : name}
              </p>
              <p className="text-xl font-semibold tracking-tight sm:text-2xl">
                You showed up on {report.active_days}{" "}
                {report.active_days === 1 ? "day" : "days"}.
              </p>
              <p className="text-sm text-white/85">
                {current
                  ? "Keep going: every active day adds to it."
                  : "Thank you for growing with DayBloom."}
              </p>
              {showReflection && (
                <MonthReflection
                  key={month}
                  month={month}
                  initial={saved}
                  refresh={refreshReflection}
                />
              )}
            </div>
          </section>
          <ReportCarousel cards={cards} label={`${name} highlights`} />
        </>
      )}
    </div>
  )
}
