"use client"

import { Bell, X } from "lucide-react"
import Link from "next/link"
import { useEffect, useRef, useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import { dismissNotification, markAllNotificationsRead } from "../actions"
import { bellLabel } from "../logic"

export type BellItem = {
  id: string
  title: string
  body: string
  url: string
  /** Pre-formatted on the server ("5 min ago"), so both renders match. */
  when: string
  unread: boolean
}

/**
 * The bell: an unread count, and a panel with recent reminders and
 * celebrations. Opening it marks them read; each can be dismissed.
 */
export function NotificationBell({
  items,
  unread,
  align = "end",
}: {
  items: BellItem[]
  unread: number
  /** Which edge the panel lines up with. */
  align?: "start" | "end"
}) {
  const [open, setOpen] = useState(false)
  // Items that were unread when the panel opened keep their dot while open.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set())
  const [saving, startTransition] = useTransition()
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("pointerdown", onPointer)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onPointer)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  function toggle() {
    const next = !open
    setOpen(next)
    if (next && unread > 0) {
      setFresh(new Set(items.filter((i) => i.unread).map((i) => i.id)))
      startTransition(async () => {
        try {
          await markAllNotificationsRead()
        } catch {
          // Offline: they stay unread and are marked next time.
        }
      })
    }
  }

  function dismiss(id: string) {
    startTransition(async () => {
      try {
        await dismissNotification(id)
      } catch {
        // Offline: the item stays until the next try.
      }
    })
  }

  return (
    <div ref={root} className="relative">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="relative size-9"
        aria-label={bellLabel(unread)}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={toggle}
      >
        <Bell aria-hidden="true" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Button>

      {open && (
        <section
          aria-label="Notifications"
          className={cn(
            "absolute top-full z-50 mt-2 grid w-[min(22rem,calc(100vw-2rem))] animate-in gap-1 surface p-2 shadow-lift duration-200 zoom-in-95 fade-in",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          <h2 className="px-2 pt-1 text-sm font-semibold">Notifications</h2>
          {items.length === 0 ? (
            <p className="px-2 py-4 text-center text-sm text-muted-foreground">
              Nothing yet. Reminders and celebrations will appear here.
            </p>
          ) : (
            <ul className="grid max-h-[60vh] gap-0.5 overflow-y-auto">
              {items.map((item) => (
                <li key={item.id} className="group flex items-start gap-1">
                  <Link
                    href={item.url}
                    onClick={() => setOpen(false)}
                    className="grid min-w-0 flex-1 gap-0.5 rounded-lg px-2 py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="flex items-center gap-2 text-sm font-medium">
                      {(item.unread || fresh.has(item.id)) && (
                        <span
                          className="size-2 shrink-0 rounded-full bg-primary"
                          aria-label="New"
                          role="img"
                        />
                      )}
                      <span className="truncate">{item.title}</span>
                    </span>
                    {item.body && (
                      <span className="text-sm text-muted-foreground">
                        {item.body}
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {item.when}
                    </span>
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="mt-1 size-8 shrink-0 text-muted-foreground"
                    aria-label={`Dismiss: ${item.title}`}
                    disabled={saving}
                    onClick={() => dismiss(item.id)}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
