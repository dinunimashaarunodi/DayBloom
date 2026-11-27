import { getGoals } from "@/features/goals/queries"
import { currentStreak, isScheduled } from "@/features/habits/logic"
import { getHabits } from "@/features/habits/queries"
import { effectiveBudgets, OVERALL } from "@/features/finance/budgets"
import { inCurrency } from "@/features/finance/logic"
import {
  getBudgetRows,
  getCategories,
  getFinanceSettings,
  getMonthTransactions,
} from "@/features/finance/queries"
import { getLastFocusDay } from "@/features/focus/queries"
import { getEntries } from "@/features/journal/queries"
import { getLanguagesOverview } from "@/features/languages/queries"
import { getTodayTasks } from "@/features/tasks/queries"
import { IdeasList } from "@/features/today/components/ideas-list"
import { buildSuggestions } from "@/features/today/suggestions"
import { getWorkoutDays } from "@/features/workouts/queries"
import { startOfMonth, type LocalDate } from "@/lib/dates/local-date"
import type { ModuleKey } from "@/lib/modules"

/** This month's budgets with what's been spent, in the main currency. */
async function budgetSnapshot(today: LocalDate) {
  const { currency } = await getFinanceSettings()
  if (!currency) return []
  const monthStart = startOfMonth(today)
  const [rows, categories, transactions] = await Promise.all([
    getBudgetRows(),
    getCategories(),
    getMonthTransactions(monthStart, currency),
  ])
  const expenses = inCurrency(transactions, currency).filter(
    (t) => t.kind === "expense",
  )
  return [...effectiveBudgets(rows, monthStart, currency)].map(
    ([scope, limit]) => ({
      name:
        scope === OVERALL
          ? "Your overall spending"
          : (categories.find((c) => c.id === scope)?.name ?? "A category"),
      limit,
      spent: expenses
        .filter((t) => scope === OVERALL || t.category_id === scope)
        .reduce((sum, t) => sum + t.amount_minor, 0),
    }),
  )
}

/** Gathers the data behind "Ideas for today" (reads only). */
export async function TodayIdeas({
  today,
  hidden,
}: {
  today: LocalDate
  hidden: readonly ModuleKey[]
}) {
  const [
    { overdue, planned },
    { habits },
    { goals },
    { logged },
    { languages },
    journal,
    lastFocus,
    budgets,
  ] = await Promise.all([
    getTodayTasks(),
    getHabits(),
    getGoals(),
    getWorkoutDays(),
    getLanguagesOverview(),
    getEntries({ query: null, limit: 1 }),
    getLastFocusDay(),
    budgetSnapshot(today),
  ])

  const ideas = buildSuggestions({
    today,
    workoutDays: logged.map((w) => w.local_date),
    goals,
    budgets,
    openTasks: [...overdue, ...planned],
    wordsDue: languages
      .filter((l) => !l.archived)
      .map((l) => ({ languageId: l.id, name: l.name, due: l.due })),
    habits: habits
      .filter((h) => isScheduled(h.days_mask, today))
      .map((h) => {
        const done = new Set<string>(h.done)
        return {
          name: h.name,
          streak: currentStreak(h, done, today),
          doneToday: done.has(today),
        }
      }),
    lastJournal: journal.entries[0]?.local_date ?? null,
    lastFocus,
    hidden,
  })

  return <IdeasList ideas={ideas} today={today} />
}
