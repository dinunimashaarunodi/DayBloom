"use client"

import { ArrowRight, BookPlus, Check, Languages } from "lucide-react"
import { useId, useState, useTransition } from "react"

import { ACCENT_CHIP } from "@/components/accent"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import { cn } from "@/lib/utils"

import { coachWriting, saveCoachWord } from "../actions"
import { COACH_MAX, type Coaching, type CoachWord } from "../coach"

const OFFLINE = "You seem to be offline. Please try again."

/**
 * Language coach under the journal editor. It reads the entry from the
 * textarea `fieldId` (the form stays uncontrolled) and only writes back when
 * the person presses "Use corrected text". Nothing is saved until they save
 * the entry; suggested words are added to their vocabulary one at a time.
 * Every button is type="button", so none of them submits the entry form.
 */
export function WritingCoach({
  fieldId,
  languages,
}: {
  fieldId: string
  languages: { id: string; name: string }[]
}) {
  const selectId = useId()
  const [languageId, setLanguageId] = useState(languages[0]?.id ?? "")
  const [coaching, setCoaching] = useState<Coaching | null>(null)
  const [added, setAdded] = useState<string[]>([])
  const [message, setMessage] = useState<{
    tone: "error" | "success"
    text: string
  } | null>(null)
  const [pending, startTransition] = useTransition()

  const field = () =>
    document.getElementById(fieldId) as HTMLTextAreaElement | null
  const language = languages.find((l) => l.id === languageId)

  function check() {
    const text = field()?.value ?? ""
    setMessage(null)
    setCoaching(null)
    setAdded([])
    startTransition(async () => {
      try {
        const result = await coachWriting({ languageId, text })
        if ("error" in result) setMessage({ tone: "error", text: result.error })
        else setCoaching(result.coaching)
      } catch {
        setMessage({ tone: "error", text: OFFLINE })
      }
    })
  }

  function applyCorrected() {
    const target = field()
    if (!target || !coaching?.corrected) return
    target.value = coaching.corrected
    target.focus()
    setCoaching({ ...coaching, corrected: null, changes: [] })
    setMessage({
      tone: "success",
      text: "The corrected text is in your entry. Save the entry to keep it.",
    })
  }

  function addWord(word: CoachWord) {
    if (!coaching) return
    startTransition(async () => {
      try {
        const result = await saveCoachWord({
          languageId: coaching.languageId,
          ...word,
        })
        if (result.error) setMessage({ tone: "error", text: result.error })
        else setAdded((list) => [...list, word.term])
      } catch {
        setMessage({ tone: "error", text: OFFLINE })
      }
    })
  }

  return (
    <section
      aria-label="Language coach"
      className="grid gap-3 rounded-2xl border border-border/70 bg-muted/30 p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-lg",
            ACCENT_CHIP.lavender,
          )}
        >
          <Languages className="size-4" aria-hidden="true" />
        </span>
        <h2 className="text-sm font-semibold">Language coach</h2>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {languages.length > 1 && (
            <>
              <label htmlFor={selectId} className="sr-only">
                Language to check
              </label>
              {/* No name: this isn't part of the entry. */}
              <NativeSelect
                id={selectId}
                value={languageId}
                onChange={(e) => {
                  setLanguageId(e.target.value)
                  setCoaching(null)
                }}
                disabled={pending}
                className="h-9 w-auto"
              >
                {languages.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </NativeSelect>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={check}
            disabled={pending || !language}
            className="h-9"
          >
            {pending && !coaching
              ? "Checking…"
              : `Check my ${language?.name ?? "writing"}`}
          </Button>
        </div>
      </div>

      {coaching && (
        <div className="grid animate-in gap-3 duration-300 fade-in">
          {!coaching.matchesLanguage ? (
            <p className="text-sm">
              {coaching.encouragement ||
                `This doesn't look like ${coaching.languageName} yet. Try a few sentences in it.`}
            </p>
          ) : (
            <>
              {coaching.encouragement && (
                <p className="text-sm">{coaching.encouragement}</p>
              )}
              {coaching.corrected ? (
                <>
                  <ul
                    aria-label="Suggested changes"
                    className="grid gap-2 text-sm"
                  >
                    {coaching.changes.map((c, i) => (
                      <li key={i} className="rounded-xl bg-card p-2.5">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-muted-foreground line-through">
                            {c.before}
                          </span>
                          <ArrowRight
                            className="size-3.5 text-muted-foreground"
                            aria-label="becomes"
                          />
                          <span className="font-medium">{c.after}</span>
                        </span>
                        {c.why && (
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {c.why}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  <Button
                    type="button"
                    onClick={applyCorrected}
                    disabled={pending}
                    className="h-9 justify-self-start"
                  >
                    <Check aria-hidden="true" />
                    Use corrected text
                  </Button>
                </>
              ) : (
                <p className="text-sm font-medium">
                  No corrections needed. Nicely done!
                </p>
              )}
              {coaching.words.length > 0 && (
                <div className="grid gap-1.5">
                  <h3 className="text-xs font-medium text-muted-foreground">
                    Words worth learning
                  </h3>
                  <ul
                    aria-label="Words worth learning"
                    className="grid gap-1.5 text-sm"
                  >
                    {coaching.words.map((w) => {
                      const done = added.includes(w.term)
                      return (
                        <li
                          key={w.term}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <span>
                            <span className="font-medium">{w.term}</span>
                            <span className="text-muted-foreground">
                              {" "}
                              – {w.meaning}
                            </span>
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => addWord(w)}
                            disabled={pending || done}
                            aria-label={
                              done
                                ? `${w.term} added`
                                : `Add ${w.term} to vocabulary`
                            }
                            className="ml-auto h-8"
                          >
                            {done ? (
                              <Check aria-hidden="true" />
                            ) : (
                              <BookPlus aria-hidden="true" />
                            )}
                            {done ? "Added" : "Add"}
                          </Button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {message && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={
            message.tone === "error"
              ? "text-sm text-destructive"
              : "text-sm text-muted-foreground"
          }
        >
          {message.text}
        </p>
      )}

      <p className="text-xs text-muted-foreground">
        Sends the entry&apos;s text (up to {COACH_MAX.toLocaleString("en")}{" "}
        characters) to Claude, an AI by Anthropic, only when you press Check.
        Nothing changes until you choose.
      </p>
    </section>
  )
}
