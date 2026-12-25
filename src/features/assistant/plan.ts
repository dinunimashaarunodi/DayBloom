// "Plan my day": the AI suggests an order for today's tasks. Pure and
// unit-tested. Tasks are numbered in the prompt (no ids leave the server),
// and the reply is always turned into an order of exactly today's tasks.
import { z } from "zod"

/** Planning needs at least two tasks; at most this many are sent. */
export const PLAN_MIN_TASKS = 2
export const PLAN_MAX_TASKS = 30

export const planReplySchema = z.object({
  order: z.array(z.number().int()),
  notes: z.array(z.object({ task: z.number().int(), note: z.string() })),
  summary: z.string(),
})
export type PlanReply = z.infer<typeof planReplySchema>

export type PlanTask = {
  id: string
  title: string
  priority: string
  timesMoved: number
}

export type PlanContext = {
  /** "Wednesday 23 December", for the prompt. */
  day: string
  /** Local time now, "HH:MM". */
  now: string
  tasks: PlanTask[]
  /** e.g. "14:00–15:00 Dentist" or "All day: Conference". */
  events: string[]
  habitsLeft: string[]
}

export type DayPlan = {
  steps: { id: string; title: string; note: string | null }[]
  summary: string
}

export const planIdsSchema = z.array(z.uuid()).min(1).max(PLAN_MAX_TASKS)

/**
 * The reply's order, repaired into a full order of `tasks`: unknown or
 * repeated numbers are dropped, and any task it left out keeps its place
 * after the others. Notes are clipped, one per task.
 */
export function toDayPlan(reply: PlanReply, tasks: PlanTask[]): DayPlan {
  const seen = new Set<number>()
  const order: number[] = []
  for (const n of reply.order) {
    if (n >= 1 && n <= tasks.length && !seen.has(n)) {
      seen.add(n)
      order.push(n)
    }
  }
  tasks.forEach((_, i) => {
    if (!seen.has(i + 1)) order.push(i + 1)
  })

  const notes = new Map<number, string>()
  for (const { task, note } of reply.notes) {
    const text = note.trim().slice(0, 200)
    if (text && !notes.has(task)) notes.set(task, text)
  }

  return {
    steps: order.map((n) => {
      const task = tasks[n - 1]!
      return { id: task.id, title: task.title, note: notes.get(n) ?? null }
    }),
    summary: reply.summary.trim().slice(0, 400),
  }
}
