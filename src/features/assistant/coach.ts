// Language coach for journal entries. Pure and unit-tested: the model's reply
// is trimmed to what the app can show and store.
import { z } from "zod"

/** Longest text the coach checks at once (keeps requests small). */
export const COACH_MAX = 2000
export const MAX_CHANGES = 8
export const MAX_WORDS = 3
// Mirror the language_words checks.
const TERM_MAX = 100
const MEANING_MAX = 200

/** What the model returns (no length rules here: structured outputs ignore them). */
export const coachReplySchema = z.object({
  matches_language: z.boolean(),
  corrected: z.string(),
  changes: z.array(
    z.object({ before: z.string(), after: z.string(), why: z.string() }),
  ),
  words: z.array(z.object({ term: z.string(), meaning: z.string() })),
  encouragement: z.string(),
})
export type CoachReply = z.infer<typeof coachReplySchema>

export const coachRequestSchema = z.object({
  languageId: z.uuid(),
  text: z
    .string()
    .trim()
    .min(3, "Write a sentence or two first.")
    .max(
      COACH_MAX,
      `The coach checks up to ${COACH_MAX.toLocaleString("en")} characters at a time.`,
    ),
})

export const coachWordSchema = z.object({
  languageId: z.uuid(),
  term: z.string().trim().min(1).max(TERM_MAX),
  meaning: z.string().trim().min(1).max(MEANING_MAX),
})
export type CoachWord = { term: string; meaning: string }

export type Coaching = {
  languageId: string
  languageName: string
  matchesLanguage: boolean
  /** null when nothing needs changing. */
  corrected: string | null
  changes: { before: string; after: string; why: string }[]
  words: CoachWord[]
  encouragement: string
}

const clip = (text: string, max: number) => text.trim().slice(0, max)

/**
 * Turns the model's reply into what the coach shows. Drops empty or
 * no-op changes, words that are too long or already in the vocabulary
 * (`knownTerms`, compared case-insensitively), and caps every list.
 */
export function toCoaching(
  reply: CoachReply,
  {
    text,
    languageId,
    languageName,
    knownTerms,
  }: {
    text: string
    languageId: string
    languageName: string
    knownTerms: string[]
  },
): Coaching {
  const encouragement = clip(reply.encouragement, 400)
  const base = { languageId, languageName, encouragement }
  if (!reply.matches_language) {
    return {
      ...base,
      matchesLanguage: false,
      corrected: null,
      changes: [],
      words: [],
    }
  }

  const corrected = reply.corrected.trim()
  const changes = reply.changes
    .map((c) => ({
      before: clip(c.before, 200),
      after: clip(c.after, 200),
      why: clip(c.why, 300),
    }))
    .filter((c) => c.before && c.after && c.before !== c.after)
    .slice(0, MAX_CHANGES)

  const known = new Set(knownTerms.map((t) => t.trim().toLocaleLowerCase()))
  const words: CoachWord[] = []
  for (const w of reply.words) {
    const term = w.term.trim()
    const meaning = w.meaning.trim()
    if (!term || !meaning || term.length > TERM_MAX) continue
    if (meaning.length > MEANING_MAX) continue
    const key = term.toLocaleLowerCase()
    if (known.has(key)) continue
    known.add(key)
    words.push({ term, meaning })
    if (words.length === MAX_WORDS) break
  }

  const unchanged = !corrected || corrected === text.trim()
  return {
    ...base,
    matchesLanguage: true,
    corrected: unchanged ? null : corrected.slice(0, COACH_MAX * 2),
    changes: unchanged ? [] : changes,
    words,
  }
}
