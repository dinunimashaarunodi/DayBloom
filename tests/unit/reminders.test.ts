import { describe, expect, it } from "vitest"

import { inQuietHours } from "@/features/reminders/logic"
import { vapidKeyToBytes } from "@/features/reminders/push"
import { bellLabel, timeAgo } from "@/features/notifications/logic"
import {
  pushSubscriptionSchema,
  reminderSettingsSchema,
} from "@/features/reminders/schema"

describe("vapidKeyToBytes", () => {
  it("decodes base64url (no padding, - and _) to bytes", () => {
    expect([...vapidKeyToBytes("AQID")]).toEqual([1, 2, 3])
    expect([...vapidKeyToBytes("-_8")]).toEqual([251, 255])
    // A real P-256 public key is 65 bytes, starting with 0x04.
    const key = vapidKeyToBytes(
      Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString(
        "base64url",
      ),
    )
    expect(key).toHaveLength(65)
    expect(key[0]).toBe(4)
  })
})

describe("reminderSettingsSchema", () => {
  const base = {
    morningTime: "07:30",
    eveningTime: "21:00",
    habitsTime: "19:00",
    reviewTime: "18:00",
    weeklyTime: "18:30",
    dailyLimit: "3",
  }

  it("reads ticked boxes as on, missing ones as off", () => {
    expect(
      reminderSettingsSchema.parse({ ...base, morningEnabled: "on" }),
    ).toEqual({
      morning_enabled: true,
      morning_time: "07:30",
      evening_enabled: false,
      evening_time: "21:00",
      habits_enabled: false,
      habits_time: "19:00",
      review_enabled: false,
      review_time: "18:00",
      weekly_enabled: false,
      weekly_time: "18:30",
      paused: false,
      quiet_start: null,
      quiet_end: null,
      daily_limit: 3,
    })
  })

  it("takes quiet hours as a pair, plus pause and a daily limit", () => {
    expect(
      reminderSettingsSchema.parse({
        ...base,
        paused: "on",
        quietStart: "22:00",
        quietEnd: "07:00",
        dailyLimit: "1",
      }),
    ).toMatchObject({
      paused: true,
      quiet_start: "22:00",
      quiet_end: "07:00",
      daily_limit: 1,
    })
    const half = reminderSettingsSchema.safeParse({
      ...base,
      quietStart: "22:00",
      quietEnd: "",
    })
    expect(half.error?.issues[0]?.message).toBe("Set both times, or neither.")
  })

  it("needs valid times and limits", () => {
    for (const bad of [{ morningTime: "25:00" }, { dailyLimit: "9" }]) {
      expect(
        reminderSettingsSchema.safeParse({ ...base, ...bad }).success,
      ).toBe(false)
    }
  })
})

describe("inQuietHours", () => {
  it("handles same-day and overnight ranges", () => {
    expect(inQuietHours("13:00", "12:00", "14:00")).toBe(true)
    expect(inQuietHours("14:00", "12:00", "14:00")).toBe(false)
    expect(inQuietHours("23:30", "22:00", "07:00")).toBe(true)
    expect(inQuietHours("06:59", "22:00", "07:00")).toBe(true)
    expect(inQuietHours("07:00", "22:00", "07:00")).toBe(false)
    expect(inQuietHours("12:00", "22:00", "07:00")).toBe(false)
  })

  it("is never quiet without a range", () => {
    expect(inQuietHours("09:00", null, null)).toBe(false)
    expect(inQuietHours("09:00", "09:00", "09:00")).toBe(false)
  })
})

describe("notification bell helpers", () => {
  const now = new Date("2026-11-27T10:00:00Z")
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString()

  it("says how long ago, in words", () => {
    expect(timeAgo(ago(20_000), now)).toBe("Just now")
    expect(timeAgo(ago(5 * 60_000), now)).toBe("5 min ago")
    expect(timeAgo(ago(3 * 3_600_000), now)).toBe("3 h ago")
    expect(timeAgo(ago(30 * 3_600_000), now)).toBe("Yesterday")
    expect(timeAgo(ago(4 * 86_400_000), now)).toBe("4 days ago")
  })

  it("names the bell with its unread count", () => {
    expect(bellLabel(0)).toBe("Notifications")
    expect(bellLabel(2)).toBe("Notifications, 2 unread")
  })
})

describe("pushSubscriptionSchema", () => {
  const sub = {
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    keys: { p256dh: "key", auth: "secret" },
  }

  it("accepts a browser subscription", () => {
    expect(pushSubscriptionSchema.safeParse(sub).success).toBe(true)
  })

  it("rejects non-https endpoints and missing keys", () => {
    expect(
      pushSubscriptionSchema.safeParse({
        ...sub,
        endpoint: "http://example.com/x",
      }).success,
    ).toBe(false)
    expect(
      pushSubscriptionSchema.safeParse({ endpoint: sub.endpoint, keys: {} })
        .success,
    ).toBe(false)
  })
})
