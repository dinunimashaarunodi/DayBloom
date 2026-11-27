"use client"

import { Mic, MicOff, Square } from "lucide-react"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"

import { Button } from "@/components/ui/button"
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@/components/ui/native-select"
import { cn } from "@/lib/utils"

import {
  DEFAULT_DICTATION_LANGUAGE,
  DICTATION_LANGUAGES,
  type DictationLanguage,
} from "../dictation"

/** The parts of the Web Speech API used here (not in TypeScript's DOM types). */
type SpeechResult = { isFinal: boolean; 0: { transcript: string } }
type SpeechEvent = {
  resultIndex: number
  results: ArrayLike<SpeechResult>
}
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechEvent) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type RecognitionClass = new () => Recognition

function recognitionClass(): RecognitionClass | null {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionClass
    webkitSpeechRecognition?: RecognitionClass
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const LANGUAGE_KEY = "daybloom-dictation-lang"

/** Nothing to subscribe to: these values don't change while the page is open. */
const noChanges = () => () => {}

function savedLanguage(): string {
  try {
    return localStorage.getItem(LANGUAGE_KEY) ?? DEFAULT_DICTATION_LANGUAGE
  } catch {
    return DEFAULT_DICTATION_LANGUAGE
  }
}

const ERRORS: Record<string, string> = {
  "not-allowed":
    "The microphone is blocked for DayBloom. Allow it in your browser's site settings, then try again.",
  "service-not-allowed":
    "Voice typing isn't available in this browser right now.",
  "audio-capture": "No microphone was found.",
  network: "Voice typing needs an internet connection.",
  "language-not-supported":
    "This browser can't recognise that language yet. Try another one.",
}

/**
 * Voice typing: speak and the words are added to the entry (`onText`),
 * in the chosen language. Uses the browser's own speech recognition, so it
 * works where the browser supports it (Chrome, Edge, Safari).
 */
export function Dictation({
  onText,
  suggested = [],
}: {
  /** Called with each finished phrase. */
  onText: (text: string) => void
  /** The languages the person is learning, offered first. */
  suggested?: DictationLanguage[]
}) {
  // Browser-only values; the server renders as if unknown (null / default).
  const supported = useSyncExternalStore(
    noChanges,
    () => recognitionClass() !== null,
    () => null,
  )
  const saved = useSyncExternalStore(
    noChanges,
    savedLanguage,
    () => DEFAULT_DICTATION_LANGUAGE,
  )
  const [chosen, setChosen] = useState<string>()
  const lang = chosen ?? saved
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState("")
  const [error, setError] = useState<string>()
  const recognition = useRef<Recognition | null>(null)
  const onTextRef = useRef(onText)

  useEffect(() => {
    onTextRef.current = onText
  }, [onText])

  // Stop listening when the form goes away.
  useEffect(() => () => recognition.current?.abort(), [])

  function chooseLanguage(code: string) {
    setChosen(code)
    try {
      localStorage.setItem(LANGUAGE_KEY, code)
    } catch {
      // Not remembered; still used for now.
    }
  }

  function start() {
    const Recognition = recognitionClass()
    if (!Recognition) return
    setError(undefined)
    const rec = new Recognition()
    rec.lang = lang
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = (event) => {
      let pending = ""
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]!
        if (result.isFinal) onTextRef.current(result[0].transcript)
        else pending += result[0].transcript
      }
      setInterim(pending)
    }
    rec.onerror = (event) => {
      // "no-speech" and "aborted" just end the session quietly.
      if (event.error in ERRORS) setError(ERRORS[event.error])
    }
    rec.onend = () => {
      setListening(false)
      setInterim("")
      recognition.current = null
    }
    recognition.current = rec
    try {
      rec.start()
      setListening(true)
    } catch {
      setError("Voice typing couldn't start. Please try again.")
    }
  }

  function stop() {
    recognition.current?.stop()
  }

  if (supported === null) return null
  if (!supported) {
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <MicOff className="size-3.5" aria-hidden="true" />
        Voice typing works in Chrome, Edge and Safari.
      </p>
    )
  }

  const others = DICTATION_LANGUAGES.filter(
    (l) => !suggested.some((s) => s.code === l.code),
  )

  return (
    <div className="grid gap-2 rounded-xl border border-dashed p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant={listening ? "default" : "outline"}
          className={cn("h-10 px-4", listening && "animate-pulse")}
          aria-pressed={listening}
          onClick={listening ? stop : start}
        >
          {listening ? (
            <>
              <Square aria-hidden="true" />
              Stop voice typing
            </>
          ) : (
            <>
              <Mic aria-hidden="true" />
              Speak to write
            </>
          )}
        </Button>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Language</span>
          <NativeSelect
            aria-label="Voice typing language"
            value={lang}
            disabled={listening}
            onChange={(event) => chooseLanguage(event.target.value)}
          >
            {suggested.length > 0 && (
              <NativeSelectOptGroup label="Languages you're learning">
                {suggested.map((l) => (
                  <NativeSelectOption key={l.code} value={l.code}>
                    {l.label}
                  </NativeSelectOption>
                ))}
              </NativeSelectOptGroup>
            )}
            <NativeSelectOptGroup
              label={suggested.length > 0 ? "Other languages" : "Languages"}
            >
              {others.map((l) => (
                <NativeSelectOption key={l.code} value={l.code}>
                  {l.label}
                </NativeSelectOption>
              ))}
            </NativeSelectOptGroup>
          </NativeSelect>
        </label>
      </div>
      <p
        aria-live="polite"
        className="min-h-5 text-sm text-muted-foreground italic"
      >
        {listening
          ? interim ||
            "Listening… speak naturally, and pause between sentences."
          : "Speaking practice: read your words back and fix anything that was misheard."}
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
