import { connection } from "next/server"

import { timeAgo } from "../logic"
import { getNotifications } from "../queries"
import { NotificationBell } from "./notification-bell"

/** Reads the session, so render it inside <Suspense>. */
export async function NotificationBellLoader({
  align,
}: {
  align?: "start" | "end"
}) {
  const { items, unread } = await getNotifications()
  await connection() // "now" must be read at request time.
  const now = new Date()
  return (
    <NotificationBell
      align={align}
      unread={unread}
      items={items.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        url: n.url,
        when: timeAgo(n.created_at, now),
        unread: n.read_at === null,
      }))}
    />
  )
}
