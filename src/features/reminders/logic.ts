// Reminder rules shared with the database (pure, unit-tested).

/** "HH:MM" (or "HH:MM:SS") as minutes after midnight. */
function minutes(time: string): number {
  const [h, m] = time.split(":")
  return Number(h) * 60 + Number(m)
}

/**
 * Is `at` inside the quiet hours start..end? A range like 22:00–07:00 wraps
 * past midnight. Mirrors public.in_quiet_hours() (DB-tested).
 */
export function inQuietHours(
  at: string,
  start: string | null,
  end: string | null,
): boolean {
  if (!start || !end) return false
  const [t, s, e] = [minutes(at), minutes(start), minutes(end)]
  if (s === e) return false
  return s < e ? t >= s && t < e : t >= s || t < e
}

export const DAILY_LIMITS = [1, 2, 3, 4, 5] as const
