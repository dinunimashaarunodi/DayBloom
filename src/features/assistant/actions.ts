"use server"

import { revalidatePath } from "next/cache"

import { getEvents } from "@/features/calendar/queries"
import { getMonthReport } from "@/features/garden/queries"
import { getHabits } from "@/features/habits/queries"
import { getProfile } from "@/features/profile/queries"
import { getTodayTasks, getUserToday } from "@/features/tasks/queries"
import { type ActionState } from "@/lib/action-state"
import { AiError, askForJson, type AiFailure } from "@/lib/ai/gemini"
import { getCurrentUser } from "@/lib/auth/session"
import {
  dayOfWeek,
  formatLocalDate,
  isLocalDate,
  isSameMonth,
  startOfMonth,
  toLocalDate,
  toLocalTime,
} from "@/lib/dates/local-date"
import { createClient } from "@/lib/supabase/server"

import {
  assistantReplySchema,
  assistantTextSchema,
  describeOperation,
  toOperations,
  undoSchema,
  type AssistantContext,
  type AssistantResult,
  type Operation,
  type Undo,
} from "./agent"
import {
  coachReplySchema,
  coachRequestSchema,
  coachWordSchema,
  toCoaching,
  type Coaching,
} from "./coach"
import type { Proposal } from "./logic"
import {
  PLAN_MAX_TASKS,
  PLAN_MIN_TASKS,
  planReplySchema,
  toDayPlan,
  type DayPlan,
} from "./plan"
import {
  monthSchema,
  reportFacts,
  reflectionReplySchema,
  toReflection,
  type MonthReflection,
} from "./reflection"
import {
  ASSISTANT_SYSTEM,
  assistantPrompt,
  COACH_SYSTEM,
  coachPrompt,
  PLAN_SYSTEM,
  planPrompt,
  REFLECTION_SYSTEM,
  reflectionPrompt,
} from "./prompts"

const AI_MESSAGES: Record<AiFailure | "ai_disabled" | "ai_limit", string> = {
  not_configured: "AI helpers aren't available on this server yet.",
  refused: "I can't help with that one. Try adding it yourself.",
  invalid: "I didn't quite get that. Try rewording it.",
  unavailable: "The AI helper isn't reachable right now. Please try again.",
  ai_disabled: "Turn on AI helpers in Settings first.",
  ai_limit: "You've used today's AI requests. They reset at midnight.",
}

/**
 * Records one AI request before calling the provider. The database refuses
 * it when AI is off or today's limit is reached.
 */
async function claimRequest(
  kind: "quick_add" | "coach" | "plan" | "reflection",
): Promise<string | null> {
  const supabase = await createClient()
  const { error } = await supabase.from("ai_requests").insert({ kind })
  if (!error) return null
  if (error.hint === "ai_disabled" || error.hint === "ai_limit") {
    return AI_MESSAGES[error.hint]
  }
  return AI_MESSAGES.unavailable
}

/** Settings → AI helpers. */
export async function saveAiSettings(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser()
  const enabled = formData.get("aiEnabled") === "on"
  const supabase = await createClient()
  const { error } = await supabase
    .from("profiles")
    .update({ ai_enabled: enabled })
    .eq("user_id", user.id)
  if (error) {
    return { status: "error", message: "We couldn't save that. Try again." }
  }
  revalidatePath("/", "layout")
  return {
    status: "success",
    message: enabled ? "AI helpers are on." : "AI helpers are off.",
  }
}

/** Journal language coach: check the text in one of the person's languages. */
export async function coachWriting(
  input: unknown,
): Promise<{ coaching: Coaching } | { error: string }> {
  const user = await getCurrentUser()
  const parsed = coachRequestSchema.safeParse(input)
  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ?? "Write a sentence or two first.",
    }
  }
  const { languageId, text } = parsed.data

  const supabase = await createClient()
  const [profile, language, words] = await Promise.all([
    getProfile(),
    supabase
      .from("languages")
      .select("id, name")
      .eq("user_id", user.id)
      .eq("id", languageId)
      .is("archived_at", null)
      .maybeSingle(),
    supabase
      .from("language_words")
      .select("term")
      .eq("user_id", user.id)
      .eq("language_id", languageId),
  ])
  if (!profile.aiEnabled) return { error: AI_MESSAGES.ai_disabled }
  if (language.error || words.error) return { error: AI_MESSAGES.unavailable }
  if (!language.data) return { error: "Choose one of your languages." }

  const limited = await claimRequest("coach")
  if (limited) return { error: limited }

  try {
    const reply = await askForJson({
      schema: coachReplySchema,
      system: COACH_SYSTEM,
      prompt: coachPrompt(text, language.data.name),
    })
    return {
      coaching: toCoaching(reply, {
        text,
        languageId,
        languageName: language.data.name,
        knownTerms: words.data.map((w) => w.term),
      }),
    }
  } catch (error) {
    if (error instanceof AiError) return { error: AI_MESSAGES[error.reason] }
    throw error
  }
}

/** Adds a word the coach suggested to that language's vocabulary. */
export async function saveCoachWord(
  input: unknown,
): Promise<{ error?: string }> {
  await getCurrentUser()
  const parsed = coachWordSchema.safeParse(input)
  if (!parsed.success) return { error: "That word can't be saved." }
  const { languageId, term, meaning } = parsed.data
  const supabase = await createClient()
  const { error } = await supabase
    .from("language_words")
    .insert({ language_id: languageId, term, meaning })
  if (error) return { error: "We couldn't save that word. Please try again." }
  revalidatePath("/languages", "layout")
  return {}
}

/**
 * Asks for a suggested order of today's tasks (its own AI request). Used by
 * the assistant's "plan my day".
 */
async function suggestDayPlan(): Promise<
  { plan: DayPlan } | { error: string }
> {
  const { today, timezone } = await getUserToday()
  const [{ planned }, events, { habits }] = await Promise.all([
    getTodayTasks(),
    getEvents(today, today, timezone),
    getHabits(),
  ])
  if (planned.length < PLAN_MIN_TASKS) {
    return { error: "Add at least two tasks for today, then I can plan it." }
  }

  const now = new Date()
  const tasks = planned.slice(0, PLAN_MAX_TASKS).map((t) => ({
    id: t.id,
    title: t.title,
    priority: t.priority,
    timesMoved: t.times_moved,
  }))
  const timeOf = (instant: string) => {
    const at = new Date(instant)
    // Events crossing midnight show the day they start or end on.
    return toLocalDate(at, timezone) === today
      ? toLocalTime(at, timezone)
      : formatLocalDate(toLocalDate(at, timezone), "short")
  }
  const weekdayBit = 1 << dayOfWeek(today)

  const limited = await claimRequest("plan")
  if (limited) return { error: limited }

  try {
    const reply = await askForJson({
      schema: planReplySchema,
      system: PLAN_SYSTEM,
      prompt: planPrompt({
        day: formatLocalDate(today, "long"),
        now: toLocalTime(now, timezone),
        tasks,
        events: events.map((e) =>
          e.all_day
            ? `All day: ${e.title}`
            : `${timeOf(e.starts_at!)}–${timeOf(e.ends_at!)} ${e.title}`,
        ),
        habitsLeft: habits
          .filter((h) => (h.days_mask & weekdayBit) !== 0)
          .filter((h) => !h.done.includes(today))
          .map((h) => h.name),
      }),
    })
    return { plan: toDayPlan(reply, tasks) }
  } catch (error) {
    if (error instanceof AiError) return { error: AI_MESSAGES[error.reason] }
    throw error
  }
}

/** Bloom report: write (or rewrite) the month's reflection from its numbers. */
export async function writeMonthReflection(
  input: unknown,
): Promise<{ reflection: MonthReflection } | { error: string }> {
  await getCurrentUser()
  const parsed = monthSchema.safeParse(input)
  const month = parsed.success ? parsed.data : null
  if (!month || !isLocalDate(month)) return { error: "Choose a month." }

  const [profile, { today }] = await Promise.all([getProfile(), getUserToday()])
  if (!profile.aiEnabled) return { error: AI_MESSAGES.ai_disabled }
  if (month > startOfMonth(today)) return { error: "Choose a month." }
  const report = await getMonthReport(month)
  const facts = reportFacts(report)
  if (report.active_days === 0 || facts.length === 0) {
    return { error: "There's nothing to reflect on for this month yet." }
  }

  const limited = await claimRequest("reflection")
  if (limited) return { error: limited }

  let reflection: MonthReflection | null
  try {
    reflection = toReflection(
      await askForJson({
        schema: reflectionReplySchema,
        system: REFLECTION_SYSTEM,
        prompt: reflectionPrompt(
          formatLocalDate(month, "month"),
          isSameMonth(month, today),
          facts,
        ),
      }),
    )
  } catch (error) {
    if (error instanceof AiError) return { error: AI_MESSAGES[error.reason] }
    throw error
  }
  if (!reflection) return { error: AI_MESSAGES.invalid }

  const supabase = await createClient()
  const { error } = await supabase
    .from("month_reflections")
    .upsert({ month, ...reflection }, { onConflict: "user_id,month" })
  if (error) return { error: "We couldn't save the reflection. Try again." }
  revalidatePath("/report")
  return { reflection }
}

/** Everything the assistant may refer to: names, open tasks and habits. */
async function assistantContext(userId: string): Promise<AssistantContext> {
  const supabase = await createClient()
  const [
    profile,
    { today },
    categories,
    languages,
    { overdue, planned },
    { habits },
  ] = await Promise.all([
    getProfile(),
    getUserToday(),
    supabase
      .from("finance_categories")
      .select("id, kind, name")
      .eq("user_id", userId)
      .is("archived_at", null),
    supabase
      .from("languages")
      .select("id, name")
      .eq("user_id", userId)
      .is("archived_at", null),
    getTodayTasks(),
    getHabits(),
  ])
  if (categories.error || languages.error) throw new AiError("unavailable")
  return {
    today,
    mainCurrency: profile.currency,
    categories: categories.data as AssistantContext["categories"],
    languages: languages.data,
    tasks: [...planned, ...overdue]
      .slice(0, 40)
      .map((t) => ({ id: t.id, title: t.title })),
    habits: habits.slice(0, 40).map((h) => ({
      id: h.id,
      name: h.name,
      doneToday: h.done.includes(today),
    })),
  }
}

/** Inserts a new item and returns its id (for Undo). */
async function insertProposal(p: Proposal): Promise<Undo | null> {
  const supabase = await createClient()
  switch (p.kind) {
    case "task": {
      const { data, error } = await supabase
        .from("tasks")
        .insert({ title: p.title, due_date: p.dueDate })
        .select("id")
        .single()
      return error ? null : { kind: "task", id: data.id }
    }
    case "expense":
    case "income": {
      const { data, error } = await supabase
        .from("transactions")
        .insert({
          kind: p.kind,
          amount_minor: p.amountMinor,
          currency: p.currency,
          category_id: p.categoryId,
          occurred_on: p.date,
          note: p.note,
        })
        .select("id")
        .single()
      return error ? null : { kind: "transaction", id: data.id }
    }
    case "workout": {
      const { data, error } = await supabase
        .from("workouts")
        .insert({
          kind: p.workoutKind,
          duration_minutes: p.minutes,
          local_date: p.date,
          title: p.title,
        })
        .select("id")
        .single()
      return error ? null : { kind: "workout", id: data.id }
    }
    case "practice": {
      const { data, error } = await supabase
        .from("language_practice")
        .insert({
          language_id: p.languageId,
          minutes: p.minutes,
          activity: p.activity,
          local_date: p.date,
        })
        .select("id")
        .single()
      return error ? null : { kind: "practice", id: data.id }
    }
  }
}

/** Runs one operation. Returns its Undo, or null with a reason. */
async function runOperation(
  op: Operation,
  ctx: AssistantContext,
): Promise<{ undo: Undo | null; failed?: string; text?: string }> {
  const supabase = await createClient()
  switch (op.kind) {
    case "add": {
      const undo = await insertProposal(op.proposal)
      return undo
        ? { undo }
        : {
            undo: null,
            failed: "Something couldn't be saved. Please try again.",
          }
    }
    case "complete_task": {
      const { data, error } = await supabase
        .from("tasks")
        .update({ status: "done" })
        .eq("id", op.taskId)
        .eq("status", "todo")
        .select("id")
      return !error && data.length === 1
        ? { undo: { kind: "uncomplete", id: op.taskId } }
        : { undo: null, failed: `“${op.title}” couldn't be ticked off.` }
    }
    case "check_habit": {
      const { error } = await supabase
        .from("habit_logs")
        .upsert(
          { habit_id: op.habitId, local_date: ctx.today },
          { onConflict: "habit_id,local_date", ignoreDuplicates: true },
        )
      return error
        ? { undo: null, failed: `“${op.name}” couldn't be checked in.` }
        : { undo: { kind: "uncheck", habitId: op.habitId, date: ctx.today } }
    }
    case "journal": {
      const { data, error } = await supabase
        .from("journal_entries")
        .insert({ local_date: ctx.today, title: null, body: op.text })
        .select("id")
        .single()
      return error
        ? { undo: null, failed: "The journal note couldn't be saved." }
        : { undo: { kind: "journal", id: data.id } }
    }
    case "plan_day": {
      const previous = ctx.tasks.map((t) => t.id)
      const result = await suggestDayPlan()
      if ("error" in result) return { undo: null, failed: result.error }
      const order = result.plan.steps.map((s) => s.id)
      const { error } = await supabase.rpc("reorder_tasks", { task_ids: order })
      if (error)
        return { undo: null, failed: "The new order couldn't be saved." }
      const first = result.plan.steps[0]?.title
      return {
        undo: {
          kind: "reorder",
          ids: previous.filter((id) => order.includes(id)),
        },
        text: first
          ? `Put today's tasks in a suggested order, starting with “${first}”`
          : undefined,
      }
    }
  }
}

/**
 * The assistant ("Hey Bloom"): understands one spoken or typed request and
 * does it straight away. It only adds things or ticks them done, and every
 * result comes with an Undo.
 */
export async function runAssistant(
  input: unknown,
): Promise<AssistantResult | { error: string }> {
  const user = await getCurrentUser()
  const parsed = assistantTextSchema.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Say that again?" }
  }
  const profile = await getProfile()
  if (!profile.aiEnabled) return { error: AI_MESSAGES.ai_disabled }

  let ctx: AssistantContext
  let operations: Operation[]
  let notes: string[]
  try {
    ctx = await assistantContext(user.id)
    const limited = await claimRequest("quick_add")
    if (limited) return { error: limited }
    const reply = await askForJson({
      schema: assistantReplySchema,
      system: ASSISTANT_SYSTEM,
      prompt: assistantPrompt(parsed.data, ctx),
    })
    ;({ operations, notes } = toOperations(reply, ctx))
  } catch (error) {
    if (error instanceof AiError) return { error: AI_MESSAGES[error.reason] }
    throw error
  }

  const done: AssistantResult["done"] = []
  for (const op of operations) {
    const result = await runOperation(op, ctx)
    const text = describeOperation(op, ctx.today)
    if (result.failed) notes.push(result.failed)
    else done.push({ text: result.text ?? text, undo: result.undo })
  }
  if (done.length > 0) revalidatePath("/", "layout")
  return { done, notes }
}

/** Reverses one assistant result. Only the person's own rows (RLS). */
export async function undoAssistant(
  input: unknown,
): Promise<{ error?: string }> {
  await getCurrentUser()
  const parsed = undoSchema.safeParse(input)
  if (!parsed.success) return { error: "That can't be undone." }
  const undo = parsed.data
  const supabase = await createClient()
  let error: unknown = null
  switch (undo.kind) {
    case "task":
      ;({ error } = await supabase
        .from("tasks")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", undo.id))
      break
    case "transaction":
      ;({ error } = await supabase
        .from("transactions")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", undo.id))
      break
    case "workout":
      ;({ error } = await supabase.from("workouts").delete().eq("id", undo.id))
      break
    case "practice":
      ;({ error } = await supabase
        .from("language_practice")
        .delete()
        .eq("id", undo.id))
      break
    case "journal":
      ;({ error } = await supabase
        .from("journal_entries")
        .delete()
        .eq("id", undo.id))
      break
    case "uncomplete":
      ;({ error } = await supabase
        .from("tasks")
        .update({ status: "todo" })
        .eq("id", undo.id))
      break
    case "uncheck":
      ;({ error } = await supabase
        .from("habit_logs")
        .delete()
        .eq("habit_id", undo.habitId)
        .eq("local_date", undo.date))
      break
    case "reorder":
      ;({ error } = await supabase.rpc("reorder_tasks", { task_ids: undo.ids }))
      break
  }
  if (error) return { error: "We couldn't undo that. Please try again." }
  revalidatePath("/", "layout")
  return {}
}
