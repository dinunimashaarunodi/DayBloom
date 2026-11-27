"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import {
  type ActionState,
  formValues,
  validationError,
} from "@/lib/action-state"
import { getCurrentUser } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

import { areasSchema, hiddenFor, profileSchema, welcomeSchema } from "./schema"

export async function updateProfile(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser()
  const values = formValues(formData, ["displayName", "timezone"])
  const parsed = profileSchema.safeParse(values)
  if (!parsed.success) return validationError(parsed.error, values)

  const supabase = await createClient()
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      timezone: parsed.data.timezone,
    })
    .eq("user_id", user.id)

  if (error) {
    return {
      status: "error",
      message: "We couldn't save your changes. Please try again.",
      values,
    }
  }

  revalidatePath("/", "layout")
  return { status: "success", message: "Saved.", values }
}

/** Settings → Your areas: which optional areas appear in the menu and on Today. */
export async function saveAreas(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser()
  const parsed = areasSchema.safeParse({ shown: formData.getAll("shown") })
  if (!parsed.success) return validationError(parsed.error)

  const supabase = await createClient()
  const { error } = await supabase
    .from("profiles")
    .update({ hidden_modules: hiddenFor(parsed.data.shown) })
    .eq("user_id", user.id)
  if (error) {
    return {
      status: "error",
      message: "We couldn't save your areas. Please try again.",
    }
  }

  revalidatePath("/", "layout")
  return { status: "success", message: "Your areas are saved." }
}

const WELCOME_ERROR = "We couldn't save that. Please try again."

/** Finishes the welcome flow: areas, starter habits and reminder times. */
export async function completeWelcome(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser()
  const values = formValues(formData, [
    "morningEnabled",
    "morningTime",
    "eveningEnabled",
    "eveningTime",
  ])
  const parsed = welcomeSchema.safeParse({
    ...values,
    shown: formData.getAll("shown"),
    habits: formData.getAll("habits"),
  })
  if (!parsed.success) return validationError(parsed.error, values)
  const answers = parsed.data
  const supabase = await createClient()

  if (answers.habits.length > 0) {
    const { error } = await supabase
      .from("habits")
      .insert(answers.habits.map((name) => ({ name, days_mask: 127 })))
    if (error) return { status: "error", message: WELCOME_ERROR, values }
  }
  if (answers.morningEnabled || answers.eveningEnabled) {
    const { error } = await supabase.from("reminder_settings").upsert(
      {
        morning_enabled: answers.morningEnabled,
        morning_time: answers.morningTime,
        evening_enabled: answers.eveningEnabled,
        evening_time: answers.eveningTime,
      },
      { onConflict: "user_id" },
    )
    if (error) return { status: "error", message: WELCOME_ERROR, values }
  }
  // Last, so a failure above leaves the welcome flow open to try again.
  const { error } = await supabase
    .from("profiles")
    .update({
      hidden_modules: hiddenFor(answers.shown),
      // The database stamps its own time.
      onboarded_at: new Date().toISOString(),
    })
    .eq("user_id", user.id)
  if (error) return { status: "error", message: WELCOME_ERROR, values }

  revalidatePath("/", "layout")
  redirect("/today")
}

/** "Skip for now": no changes, just don't show the welcome flow again. */
export async function skipWelcome(): Promise<{ error?: string }> {
  const user = await getCurrentUser()
  const supabase = await createClient()
  const { error } = await supabase
    .from("profiles")
    .update({ onboarded_at: new Date().toISOString() })
    .eq("user_id", user.id)
  if (error) return { error: WELCOME_ERROR }
  revalidatePath("/", "layout")
  redirect("/today")
}
