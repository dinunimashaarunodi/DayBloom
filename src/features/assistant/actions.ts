"use server"

import { revalidatePath } from "next/cache"

import { getEvents } from "@/features/calendar/queries"
import { getMonthReport } from "@/features/garden/queries"
import { getHabits } from "@/features/habits/queries"
import { getProfile } from "@/features/profile/queries"
import { getTodayTasks, getUserToday } from "@/features/tasks/queries"
import { type ActionState } from "@/lib/action-state"
import { AiError, askForJson, type AiFailure } from "@/lib/ai/claude"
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
  coachReplySchema,
  coachRequestSchema,
  coachWordSchema,
  toCoaching,
  type Coaching,
} from "./coach"
import {
  proposalSchema,
  quickAddReplySchema,
  toProposal,
  type Proposal,
} from "./logic"
import {
  PLAN_MAX_TASKS,
  PLAN_MIN_TASKS,
  planIdsSchema,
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
  COACH_SYSTEM,
  coachPrompt,
  REFLECTION_SYSTEM,
  reflectionPrompt,
  PLAN_SYSTEM,
  planPrompt,
  QUICK_ADD_SYSTEM,
  quickAddPrompt,
} from "./prompts"
import { quickAddNoteSchema } from "./schema"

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

export type UnderstandResult =
  { proposal: Proposal; today: string } | { error: string }

/** Quick add, step 1: ask Claude what the note means. Nothing is saved yet. */
export async function understandQuickAdd(
  note: string,
): Promise<UnderstandResult> {
  const user = await getCurrentUser()
  const parsed = quickAddNoteSchema.safeParse(note)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Type a short note." }
  }

  const supabase = await createClient()
  const [profile, { today }, categories, languages] = await Promise.all([
    getProfile(),
    getUserToday(),
    supabase
      .from("finance_categories")
      .select("id, kind, name")
      .eq("user_id", user.id)
      .is("archived_at", null),
    supabase
      .from("languages")
      .select("id, name")
      .eq("user_id", user.id)
      .is("archived_at", null),
  ])
  if (!profile.aiEnabled) return { error: AI_MESSAGES.ai_disabled }
  if (categories.error || languages.error) {
    return { error: AI_MESSAGES.unavailable }
  }

  const limited = await claimRequest("quick_add")
  if (limited) return { error: limited }

  const ctx = {
    today,
    mainCurrency: profile.currency,
    categories: categories.data as {
      id: string
      kind: "expense" | "income"
      name: string
    }[],
    languages: languages.data,
  }
  try {
    const reply = await askForJson({
      schema: quickAddReplySchema,
      system: QUICK_ADD_SYSTEM,
      prompt: quickAddPrompt(parsed.data, ctx),
    })
    const result = toProposal(reply, ctx)
    return "error" in result ? result : { proposal: result.proposal, today }
  } catch (error) {
    if (error instanceof AiError) return { error: AI_MESSAGES[error.reason] }
    throw error
  }
}

/** Quick add, step 2: save what the person confirmed. */
export async function saveQuickAdd(
  input: unknown,
): Promise<{ error?: string }> {
  await getCurrentUser()
  const parsed = proposalSchema.safeParse(input)
  if (!parsed.success) return { error: "That item can't be saved." }
  const p = parsed.data
  const supabase = await createClient()

  let error: unknown = null
  switch (p.kind) {
    case "task":
      ;({ error } = await supabase
        .from("tasks")
        .insert({ title: p.title, due_date: p.dueDate }))
      break
    case "expense":
    case "income":
      ;({ error } = await supabase.from("transactions").insert({
        kind: p.kind,
        amount_minor: p.amountMinor,
        currency: p.currency,
        category_id: p.categoryId,
        occurred_on: p.date,
        note: p.note,
      }))
      break
    case "workout":
      ;({ error } = await supabase.from("workouts").insert({
        kind: p.workoutKind,
        duration_minutes: p.minutes,
        local_date: p.date,
        title: p.title,
      }))
      break
    case "practice":
      ;({ error } = await supabase.from("language_practice").insert({
        language_id: p.languageId,
        minutes: p.minutes,
        activity: p.activity,
        local_date: p.date,
      }))
      break
  }
  if (error) return { error: "We couldn't save that. Please try again." }

  for (const path of [
    "/today",
    "/tasks",
    "/finance",
    "/workouts",
    "/languages",
  ])
    revalidatePath(path, "layout")
  return {}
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
      effort: "medium",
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

/** "Plan my day": a suggested order for today's open tasks. Nothing changes yet. */
export async function planMyDay(): Promise<
  { plan: DayPlan } | { error: string }
> {
  await getCurrentUser()
  const [profile, { today, timezone }] = await Promise.all([
    getProfile(),
    getUserToday(),
  ])
  if (!profile.aiEnabled) return { error: AI_MESSAGES.ai_disabled }
  const [{ planned }, events, { habits }] = await Promise.all([
    getTodayTasks(),
    getEvents(today, today, timezone),
    getHabits(),
  ])
  if (planned.length < PLAN_MIN_TASKS) {
    return { error: "Add at least two tasks for today, then plan." }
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

/** Saves the suggested order the person accepted. */
export async function applyDayPlan(ids: unknown): Promise<{ error?: string }> {
  await getCurrentUser()
  const parsed = planIdsSchema.safeParse(ids)
  if (!parsed.success) return { error: "That order can't be saved." }
  const supabase = await createClient()
  const { error } = await supabase.rpc("reorder_tasks", {
    task_ids: parsed.data,
  })
  if (error) return { error: "We couldn't save that order. Please try again." }
  revalidatePath("/today", "layout")
  revalidatePath("/tasks", "layout")
  return {}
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

/** Removes a month's reflection. */
export async function deleteMonthReflection(
  input: unknown,
): Promise<{ error?: string }> {
  const user = await getCurrentUser()
  const parsed = monthSchema.safeParse(input)
  if (!parsed.success) return { error: "Choose a month." }
  const supabase = await createClient()
  const { error } = await supabase
    .from("month_reflections")
    .delete()
    .eq("user_id", user.id)
    .eq("month", parsed.data)
  if (error) return { error: "We couldn't remove it. Please try again." }
  revalidatePath("/report")
  return {}
}
