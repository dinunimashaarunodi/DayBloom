// Wake word handling for the hands-free assistant. Pure and unit-tested; the
// browser's speech recognition lives in components/assistant.tsx.

/**
 * "Hey Bloom" and close mishearings of it ("hi bloom", "okay bloom",
 * "hey day bloom", "hey blume"), at the start of a word.
 */
const WAKE =
  /\b(?:hey|hi|hay|ok|okay)[\s,.!]+(?:day\s*)?(?:bloom|blume|blum|bloon)\b[\s,.!?:]*/i

/**
 * Finds the wake word in a phrase. Returns null if there is none; otherwise
 * the command after it ("" when the person only said the wake word).
 */
export function afterWakeWord(phrase: string): string | null {
  const match = WAKE.exec(phrase)
  if (!match) return null
  return phrase.slice(match.index + match[0].length).trim()
}

/** How long after a bare "Hey Bloom" the next phrase counts as the command. */
export const FOLLOW_UP_MS = 8000

/** Hands-free is remembered per device. */
export const HANDS_FREE_KEY = "daybloom:hands-free"
