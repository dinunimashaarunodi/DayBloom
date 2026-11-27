"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { getCurrentUser } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

/** Marks every unread notification as read (when the bell is opened). */
export async function markAllNotificationsRead(): Promise<{ error?: string }> {
  const user = await getCurrentUser()
  const supabase = await createClient()
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("read_at", null)
  if (error) return { error: "We couldn't update your notifications." }
  revalidatePath("/", "layout")
  return {}
}

/** Removes one notification from the list. */
export async function dismissNotification(
  id: string,
): Promise<{ error?: string }> {
  await getCurrentUser()
  if (!z.uuid().safeParse(id).success) return { error: "Not found." }
  const supabase = await createClient()
  const { error } = await supabase.from("notifications").delete().eq("id", id)
  if (error) return { error: "We couldn't remove that notification." }
  revalidatePath("/", "layout")
  return {}
}
