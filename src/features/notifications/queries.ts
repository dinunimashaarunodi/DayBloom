import "server-only"

import { cache } from "react"

import { getCurrentUser } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

export type AppNotification = {
  id: string
  kind: string
  title: string
  body: string
  url: string
  created_at: string
  read_at: string | null
}

/** How many recent notifications the bell lists. */
const RECENT = 20

/** The latest notifications and how many are unread. */
export const getNotifications = cache(async () => {
  const user = await getCurrentUser()
  const supabase = await createClient()
  const [recent, unread] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, kind, title, body, url, created_at, read_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(RECENT),
    supabase
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .is("read_at", null),
  ])
  if (recent.error || unread.error) {
    throw new Error("We couldn't load your notifications.")
  }
  return {
    items: recent.data as AppNotification[],
    unread: unread.count ?? 0,
  }
})
