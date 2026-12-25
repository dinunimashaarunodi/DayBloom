// Quick add ("Tell DayBloom"): what the model may return, and how its reply
// becomes a proposal the person confirms. Pure and unit-tested; the model's
// reply is never trusted as it is.
import { z } from "zod"

import {
  addDays,
  compareLocalDates,
  formatLocalDate,
  isLocalDate,
  type LocalDate,
} from "@/lib/dates/local-date"
import { formatMoney, parseAmount } from "@/lib/money"

/** Requests per person per local day. Mirrors public.ai_daily_limit(). */
export const AI_DAILY_LIMIT = 30

export const WORKOUT_KINDS = [
  "strength",
  "cardio",
  "walk",
  "yoga",
  "sport",
  "other",
] as const
export const PRACTICE_ACTIVITIES = [
  "lesson",
  "vocabulary",
  "reading",
  "listening",
  "speaking",
  "writing",
  "other",
] as const

/** What the model fills in (structured output). Every field is required but may be null. */
export const quickAddReplySchema = z.object({
  kind: z.enum(["task", "expense", "income", "workout", "practice", "unclear"]),
  title: z.string().nullable(),
  date: z.string().nullable(),
  amount: z.string().nullable(),
  currency: z.string().nullable(),
  category: z.string().nullable(),
  minutes: z.number().int().nullable(),
  workout_kind: z.enum(WORKOUT_KINDS).nullable(),
  language: z.string().nullable(),
  activity: z.enum(PRACTICE_ACTIVITIES).nullable(),
  question: z.string().nullable(),
})
export type QuickAddReply = z.infer<typeof quickAddReplySchema>

const minutes = z.number().int().min(1).max(600)
const id = z.uuid()

/** A confirmed proposal, as the browser sends it back to be saved. */
export const proposalSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("task"),
    title: z.string().trim().min(1).max(200),
    dueDate: z.custom<LocalDate>(isLocalDate),
  }),
  z.object({
    kind: z.enum(["expense", "income"]),
    amountMinor: z.number().int().min(1).max(1_000_000_000_000),
    currency: z.string().regex(/^[A-Z]{3}$/),
    categoryId: id.nullable(),
    categoryName: z.string().nullable(),
    date: z.custom<LocalDate>(isLocalDate),
    note: z.string().trim().min(1).max(500).nullable(),
  }),
  z.object({
    kind: z.literal("workout"),
    workoutKind: z.enum(WORKOUT_KINDS),
    minutes,
    date: z.custom<LocalDate>(isLocalDate),
    title: z.string().trim().min(1).max(80).nullable(),
  }),
  z.object({
    kind: z.literal("practice"),
    languageId: id,
    languageName: z.string(),
    minutes,
    activity: z.enum(PRACTICE_ACTIVITIES),
    date: z.custom<LocalDate>(isLocalDate),
  }),
])
export type Proposal = z.infer<typeof proposalSchema>

export type QuickAddContext = {
  today: LocalDate
  /** profiles.currency, or null until Finance is set up. */
  mainCurrency: string | null
  categories: { id: string; kind: "expense" | "income"; name: string }[]
  languages: { id: string; name: string }[]
}

type Result = { proposal: Proposal } | { error: string }

const UNCLEAR =
  "I couldn't tell what to add. Try something like “Spent 1,500 on lunch” or “Call the bank tomorrow”."

function clean(text: string | null, max: number): string | null {
  const value = text?.trim() ?? ""
  return value === "" ? null : value.slice(0, max)
}

function dateOr(value: string | null, today: LocalDate): LocalDate | null {
  if (value === null || value.trim() === "") return today
  return isLocalDate(value) ? value : null
}

function sameName(a: string, b: string) {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()
}

/** Turns the model's reply into something to confirm, or a friendly reason why not. */
export function toProposal(reply: QuickAddReply, ctx: QuickAddContext): Result {
  const { today } = ctx
  if (reply.kind === "unclear") {
    return { error: clean(reply.question, 200) ?? UNCLEAR }
  }

  const date = dateOr(reply.date, today)
  if (date === null) return { error: "I couldn't work out the date." }
  const future = compareLocalDates(date, today) > 0

  if (reply.kind === "task") {
    const title = clean(reply.title, 200)
    if (title === null) return { error: UNCLEAR }
    if (compareLocalDates(date, today) < 0) {
      return { error: "That date has already passed. Pick today or later." }
    }
    return { proposal: { kind: "task", title, dueDate: date } }
  }

  if (future) {
    return { error: "That's a future day. Log it on the day it happens." }
  }

  if (reply.kind === "expense" || reply.kind === "income") {
    const currency = reply.currency?.toUpperCase() ?? ctx.mainCurrency
    if (ctx.mainCurrency === null) {
      return { error: "Set up Finance first, then I can add money for you." }
    }
    if (!currency || !/^[A-Z]{3}$/.test(currency)) {
      return { error: "I couldn't tell the currency." }
    }
    const amount = parseAmount(reply.amount ?? "", currency)
    if (!amount.ok) return { error: "I couldn't tell the amount." }
    const category = reply.category
      ? ctx.categories.find(
          (c) => c.kind === reply.kind && sameName(c.name, reply.category!),
        )
      : undefined
    return {
      proposal: {
        kind: reply.kind,
        amountMinor: amount.minor,
        currency,
        categoryId: category?.id ?? null,
        categoryName: category?.name ?? null,
        date,
        note: clean(reply.title, 500),
      },
    }
  }

  const mins = reply.minutes
  if (mins === null || mins < 1 || mins > 600) {
    return { error: "How many minutes was it? Add that and try again." }
  }

  if (reply.kind === "workout") {
    return {
      proposal: {
        kind: "workout",
        workoutKind: reply.workout_kind ?? "other",
        minutes: mins,
        date,
        title: clean(reply.title, 80),
      },
    }
  }

  // Practice: the language must be one the person already learns.
  const language =
    (reply.language
      ? ctx.languages.find((l) => sameName(l.name, reply.language!))
      : undefined) ??
    (ctx.languages.length === 1 && !reply.language
      ? ctx.languages[0]
      : undefined)
  if (!language) {
    return {
      error: reply.language
        ? `Add ${reply.language} in Languages first, then log practice for it.`
        : "Which language was it?",
    }
  }
  return {
    proposal: {
      kind: "practice",
      languageId: language.id,
      languageName: language.name,
      minutes: mins,
      activity: reply.activity ?? "other",
      date,
    },
  }
}

function dayWords(date: LocalDate, today: LocalDate) {
  if (compareLocalDates(date, today) === 0) return "today"
  if (compareLocalDates(date, addDays(today, 1)) === 0) return "tomorrow"
  if (compareLocalDates(date, addDays(today, -1)) === 0) return "yesterday"
  return formatLocalDate(date, "long")
}

/** The confirmation line, e.g. "Expense: LKR 1,500.00 · Food · today". */
export function describeProposal(p: Proposal, today: LocalDate): string {
  switch (p.kind) {
    case "task":
      return `Task: “${p.title}”, due ${dayWords(p.dueDate, today)}`
    case "expense":
    case "income":
      return [
        `${p.kind === "expense" ? "Expense" : "Income"}: ${formatMoney(p.amountMinor, p.currency)}`,
        p.categoryName ?? "No category",
        p.note,
        dayWords(p.date, today),
      ]
        .filter(Boolean)
        .join(" · ")
    case "workout":
      return [
        `Workout: ${p.title ?? p.workoutKind}`,
        `${p.minutes} min`,
        dayWords(p.date, today),
      ].join(" · ")
    case "practice":
      return [
        `${p.languageName} practice: ${p.activity}`,
        `${p.minutes} min`,
        dayWords(p.date, today),
      ].join(" · ")
  }
}

/** Where the new item shows up. */
export function proposalHref(p: Proposal): string {
  switch (p.kind) {
    case "task":
      return "/today"
    case "expense":
    case "income":
      return "/finance"
    case "workout":
      return "/workouts"
    case "practice":
      return `/languages/${p.languageId}`
  }
}
