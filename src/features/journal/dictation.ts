/**
 * Voice typing for the journal (pure helpers; the browser part is in
 * components/dictation.tsx). Language codes are BCP 47 tags, as the
 * browser's speech recognition expects.
 */

export type DictationLanguage = { code: string; label: string }

/** Common languages, including those spoken in Sri Lanka. */
export const DICTATION_LANGUAGES: DictationLanguage[] = [
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "si-LK", label: "Sinhala" },
  { code: "ta-IN", label: "Tamil" },
  { code: "hi-IN", label: "Hindi" },
  { code: "es-ES", label: "Spanish (Spain)" },
  { code: "es-MX", label: "Spanish (Mexico)" },
  { code: "fr-FR", label: "French" },
  { code: "de-DE", label: "German" },
  { code: "it-IT", label: "Italian" },
  { code: "pt-BR", label: "Portuguese (Brazil)" },
  { code: "pt-PT", label: "Portuguese (Portugal)" },
  { code: "nl-NL", label: "Dutch" },
  { code: "ru-RU", label: "Russian" },
  { code: "ar-SA", label: "Arabic" },
  { code: "tr-TR", label: "Turkish" },
  { code: "ja-JP", label: "Japanese" },
  { code: "ko-KR", label: "Korean" },
  { code: "zh-CN", label: "Chinese (Mandarin)" },
]

export const DEFAULT_DICTATION_LANGUAGE = "en-US"

/** "Spanish (Spain)" → "spanish": the name people type in Languages. */
function baseName(label: string): string {
  return label
    .replace(/\s*\(.*\)$/, "")
    .trim()
    .toLowerCase()
}

/**
 * The dictation languages matching the languages a person is learning (by
 * name, ignoring case and region), in the order they're listed there.
 */
export function learnerLanguages(names: string[]): DictationLanguage[] {
  return names.flatMap((name) =>
    DICTATION_LANGUAGES.filter(
      (lang) => baseName(lang.label) === name.trim().toLowerCase(),
    ),
  )
}

/**
 * Adds spoken text to what's already written: one space between them (none
 * after a line break), and never more than `max` characters.
 */
export function appendTranscript(
  existing: string,
  spoken: string,
  max: number,
): string {
  const text = spoken.trim()
  if (!text) return existing
  const joined =
    existing === "" || /\s$/.test(existing)
      ? existing + text
      : `${existing} ${text}`
  return joined.slice(0, max)
}
