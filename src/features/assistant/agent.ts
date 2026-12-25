// The DayBloom assistant ("Hey Bloom"): one request, spoken or typed, becomes
// a few safe operations. Pure and unit-tested. The model's reply is never
// trusted as it is: every action is checked against the person's own data.
// Operations only ever add things or tick them done (never delete, never move
// a task to another day), and each one can be undone.
import { z } from "zod"

import { type LocalDate } from "@/lib/dates/local-date"

import {
  describeProposal,
  PRACTICE_ACTIVITIES,
  toProposal,
  WORKOUT_KINDS,
  type Proposal,
  type QuickAddContext,
} from "./logic"

export const ASSISTANT_MAX_TEXT = 500
export const ASSISTANT_MAX_ACTIONS = 5
const JOURNAL_MAX = 5000

export const assistantTextSchema = z
  .string()
  .trim()
  .min(2, "Say or type what you'd like to do.")
  .max(ASSISTANT_MAX_TEXT, "That's a bit long. Try a shorter request.")

const ACTION_KINDS = [
  "task",
  "expense",
  "income",
  "workout",
  "practice",
  "complete_task",
  "check_habit",
  "journal",
  "plan_day",
] as const

/** What the model returns: a list of actions (all fields present, may be null). */
export const assistantReplySchema = z.object({
  actions: z.array(
    z.object({
      kind: z.enum(ACTION_KINDS),
      title: z.string().nullable(),
      date: z.string().nullable(),
      amount: z.string().nullable(),
      currency: z.string().nullable(),
      category: z.string().nullable(),
      minutes: z.number().int().nullable(),
      workout_kind: z.enum(WORKOUT_KINDS).nullable(),
      language: z.string().nullable(),
      activity: z.enum(PRACTICE_ACTIVITIES).nullable(),
      task: z.number().int().nullable(),
      habit: z.number().int().nullable(),
      text: z.string().nullable(),
    }),
  ),
  question: z.string().nullable(),
})
export type AssistantReply = z.infer<typeof assistantReplySchema>
type Action = AssistantReply["actions"][number]

export type AssistantContext = QuickAddContext & {
  /** Open tasks due today or earlier, numbered 1… in the prompt. */
  tasks: { id: string; title: string }[]
  /** Active habits, numbered 1… in the prompt. */
  habits: { id: string; name: string; doneToday: boolean }[]
}

export type Operation =
  | { kind: "add"; proposal: Proposal }
  | { kind: "complete_task"; taskId: string; title: string }
  | { kind: "check_habit"; habitId: string; name: string }
  | { kind: "journal"; text: string }
  | { kind: "plan_day" }

const NOTHING =
  "I didn't catch anything to do. Try “Add call the bank tomorrow” or “I went for my walk”."

/**
 * Checks each action against the person's data. Returns the operations to
 * run and short notes about anything skipped (in the order they were asked).
 */
export function toOperations(
  reply: AssistantReply,
  ctx: AssistantContext,
): { operations: Operation[]; notes: string[] } {
  const operations: Operation[] = []
  const notes: string[] = []
  const usedTasks = new Set<string>()
  const usedHabits = new Set<string>()
  let planned = false

  for (const action of reply.actions.slice(0, ASSISTANT_MAX_ACTIONS)) {
    const result = toOperation(action, ctx)
    if ("note" in result) {
      notes.push(result.note)
      continue
    }
    const op = result.operation
    if (op.kind === "complete_task") {
      if (usedTasks.has(op.taskId)) continue
      usedTasks.add(op.taskId)
    }
    if (op.kind === "check_habit") {
      if (usedHabits.has(op.habitId)) continue
      usedHabits.add(op.habitId)
    }
    if (op.kind === "plan_day") {
      if (planned) continue
      planned = true
    }
    operations.push(op)
  }

  if (operations.length === 0 && notes.length === 0) {
    notes.push(reply.question?.trim().slice(0, 200) || NOTHING)
  }
  return { operations, notes }
}

function pick<T>(list: T[], n: number | null): T | undefined {
  return n !== null && n >= 1 && n <= list.length ? list[n - 1] : undefined
}

function toOperation(
  action: Action,
  ctx: AssistantContext,
): { operation: Operation } | { note: string } {
  switch (action.kind) {
    case "complete_task": {
      const task = pick(ctx.tasks, action.task)
      return task
        ? {
            operation: {
              kind: "complete_task",
              taskId: task.id,
              title: task.title,
            },
          }
        : { note: "I couldn't tell which task you finished." }
    }
    case "check_habit": {
      const habit = pick(ctx.habits, action.habit)
      if (!habit) return { note: "I couldn't tell which habit you meant." }
      if (habit.doneToday) {
        return { note: `“${habit.name}” is already checked in today.` }
      }
      return {
        operation: { kind: "check_habit", habitId: habit.id, name: habit.name },
      }
    }
    case "journal": {
      const text = action.text?.trim().slice(0, JOURNAL_MAX)
      return text
        ? { operation: { kind: "journal", text } }
        : { note: "What would you like to write in your journal?" }
    }
    case "plan_day":
      return ctx.tasks.length >= 2
        ? { operation: { kind: "plan_day" } }
        : { note: "Add at least two tasks for today, then I can plan it." }
    default: {
      const result = toProposal(
        {
          kind: action.kind,
          title: action.title,
          date: action.date,
          amount: action.amount,
          currency: action.currency,
          category: action.category,
          minutes: action.minutes,
          workout_kind: action.workout_kind,
          language: action.language,
          activity: action.activity,
          question: null,
        },
        ctx,
      )
      return "error" in result
        ? { note: result.error }
        : { operation: { kind: "add", proposal: result.proposal } }
    }
  }
}

/** What was done, in a short sentence (shown and spoken). */
export function describeOperation(op: Operation, today: LocalDate): string {
  switch (op.kind) {
    case "add":
      return `Added ${lowerFirst(describeProposal(op.proposal, today))}`
    case "complete_task":
      return `Ticked off “${op.title}”`
    case "check_habit":
      return `Checked in “${op.name}”`
    case "journal":
      return "Saved a journal note for today"
    case "plan_day":
      return "Put today's tasks in a suggested order"
  }
}

const lowerFirst = (text: string) =>
  text.charAt(0).toLowerCase() + text.slice(1)

/** How to reverse one operation. The server re-checks ownership (RLS). */
export const undoSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.enum(["task", "transaction", "workout", "practice", "journal"]),
    id: z.uuid(),
  }),
  z.object({ kind: z.literal("uncomplete"), id: z.uuid() }),
  z.object({
    kind: z.literal("uncheck"),
    habitId: z.uuid(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
  z.object({
    kind: z.literal("reorder"),
    ids: z.array(z.uuid()).min(1).max(30),
  }),
])
export type Undo = z.infer<typeof undoSchema>

export type AssistantResult = {
  done: { text: string; undo: Undo | null }[]
  notes: string[]
}

/** One line to read aloud: what was done, then anything skipped. */
export function spokenSummary(result: AssistantResult): string {
  return [...result.done.map((d) => d.text), ...result.notes]
    .join(". ")
    .replaceAll(/[“”]/g, "")
    .trim()
}
