"use client"

import { Mic, Send, Sparkles, Undo2, X } from "lucide-react"
import { useEffect, useId, useRef, useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

import { runAssistant, undoAssistant } from "../actions"
import { spokenSummary, type Undo } from "../agent"
import { afterWakeWord, FOLLOW_UP_MS, HANDS_FREE_KEY } from "../speech"

/** The parts of the Web Speech API used here (not in TypeScript's DOM types). */
type SpeechResult = { isFinal: boolean; 0: { transcript: string } }
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult:
    | ((event: {
        resultIndex: number
        results: ArrayLike<SpeechResult>
      }) => void)
    | null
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

type Phase = "idle" | "waiting" | "hearing" | "thinking"
type Item = { text: string; undo: Undo | null; undone?: boolean }

const OFFLINE = "You seem to be offline. Please try again."

/**
 * Bloom, the assistant: one small button in the corner of every page. Say
 * "Hey Bloom, …" (hands-free, remembered per device), tap the mic, or type.
 * It does the request straight away, shows and reads out what it did, and
 * offers Undo. It only adds things or ticks them done.
 */
export function Assistant() {
  const inputId = useId()
  const handsFreeId = useId()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const [items, setItems] = useState<Item[]>([])
  const [notes, setNotes] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>("idle")
  const [heard, setHeard] = useState("")
  const [supported, setSupported] = useState(false)
  const [handsFree, setHandsFree] = useState(false)
  const [pending, startTransition] = useTransition()

  const recognition = useRef<Recognition | null>(null)
  const listening = useRef(false) // should the hands-free loop be running?
  const busy = useRef(false) // thinking or speaking: don't listen
  const followUntil = useRef(0)
  const restarts = useRef<number[]>([])
  const handleRef = useRef<(command: string) => void>(() => {})

  useEffect(() => {
    // Client-only facts, read once after the first render.
    /* eslint-disable react-hooks/set-state-in-effect */
    setSupported(recognitionClass() !== null)
    try {
      setHandsFree(localStorage.getItem(HANDS_FREE_KEY) === "on")
    } catch {
      // Storage blocked: hands-free starts off.
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [])

  function speak(sentence: string, then?: () => void) {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : null
    if (!synth || !sentence) {
      then?.()
      return
    }
    // Some browsers never report the end of speech; carry on anyway.
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      then?.()
    }
    setTimeout(finish, 2000 + sentence.length * 80)
    synth.cancel()
    const utterance = new SpeechSynthesisUtterance(sentence)
    utterance.lang = navigator.language || "en-US"
    utterance.onend = finish
    utterance.onerror = finish
    synth.speak(utterance)
  }

  function stopListening() {
    const rec = recognition.current
    recognition.current = null
    if (rec) {
      rec.onend = null
      rec.abort()
    }
  }

  /** The hands-free loop: always one recognition session while it's on. */
  function startListening() {
    const Recognition = recognitionClass()
    if (!Recognition || !listening.current || busy.current) return
    if (recognition.current) return
    const rec = new Recognition()
    rec.lang = navigator.language || "en-US"
    rec.continuous = true
    rec.interimResults = false
    rec.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]!
        if (!result.isFinal) continue
        const phrase = result[0].transcript.trim()
        if (Date.now() < followUntil.current) {
          followUntil.current = 0
          handleRef.current(afterWakeWord(phrase) || phrase)
          return
        }
        const command = afterWakeWord(phrase)
        if (command === null) continue
        if (command) {
          handleRef.current(command)
          return
        }
        followUntil.current = Date.now() + FOLLOW_UP_MS
        setPhase("hearing")
        setOpen(true)
      }
    }
    rec.onerror = (event) => {
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        listening.current = false
        setHandsFree(false)
        setPhase("idle")
        setError("Allow the microphone for this site to use “Hey Bloom”.")
      }
    }
    rec.onend = () => {
      recognition.current = null
      if (!listening.current || busy.current) return
      // Restart, unless it keeps ending at once (then give up politely).
      const now = Date.now()
      restarts.current = [
        ...restarts.current.filter((t) => now - t < 10_000),
        now,
      ]
      if (restarts.current.length > 6) {
        listening.current = false
        setHandsFree(false)
        setPhase("idle")
        setError("Listening stopped. Tap the mic or turn hands-free on again.")
        return
      }
      setTimeout(startListening, 250)
    }
    recognition.current = rec
    try {
      rec.start()
      setPhase((p) => (p === "thinking" ? p : "waiting"))
    } catch {
      recognition.current = null
    }
  }

  // Hands-free on/off.
  useEffect(() => {
    listening.current = handsFree && supported
    if (listening.current) startListening()
    else {
      stopListening()
      setPhase((p) => (p === "waiting" || p === "hearing" ? "idle" : p))
    }
    return stopListening
    // startListening reads refs only; it doesn't need to re-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handsFree, supported])

  function resume() {
    busy.current = false
    if (listening.current) startListening()
    else setPhase("idle")
  }

  /** Runs one request (spoken or typed) and reports the result. */
  function handle(command: string) {
    const request = command.trim()
    if (request.length < 2) return
    busy.current = true
    stopListening()
    setHeard(request)
    setError(null)
    setPhase("thinking")
    setOpen(true)
    startTransition(async () => {
      let spoken = ""
      try {
        const result = await runAssistant(request)
        if ("error" in result) {
          setError(result.error)
          spoken = result.error
        } else {
          setItems(result.done.map((d) => ({ text: d.text, undo: d.undo })))
          setNotes(result.notes)
          spoken = spokenSummary(result)
          setText("")
        }
      } catch {
        setError(OFFLINE)
        spoken = OFFLINE
      }
      setPhase("idle")
      speak(spoken, resume)
    })
  }
  handleRef.current = handle

  /** One spoken request without the wake word (tap the mic). */
  function listenOnce() {
    const Recognition = recognitionClass()
    if (!Recognition) return
    busy.current = true
    stopListening()
    setError(null)
    setPhase("hearing")
    const rec = new Recognition()
    rec.lang = navigator.language || "en-US"
    rec.continuous = false
    rec.interimResults = false
    let got = false
    rec.onresult = (event) => {
      const result = event.results[event.resultIndex]
      if (!result?.isFinal || got) return
      got = true
      const phrase = result[0].transcript
      handle(afterWakeWord(phrase) || phrase)
    }
    rec.onerror = (event) => {
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        setError("Allow the microphone for this site to talk to Bloom.")
      }
    }
    rec.onend = () => {
      if (!got) {
        setPhase("idle")
        resume()
      }
    }
    try {
      rec.start()
    } catch {
      resume()
    }
  }

  function toggleHandsFree(on: boolean) {
    setError(null)
    setHandsFree(on)
    try {
      localStorage.setItem(HANDS_FREE_KEY, on ? "on" : "off")
    } catch {
      // Not remembered; still applies now.
    }
  }

  function undo(index: number) {
    const item = items[index]
    if (!item?.undo || item.undone) return
    startTransition(async () => {
      try {
        const result = await undoAssistant(item.undo)
        if (result.error) setError(result.error)
        else
          setItems((list) =>
            list.map((it, i) => (i === index ? { ...it, undone: true } : it)),
          )
      } catch {
        setError(OFFLINE)
      }
    })
  }

  const status =
    phase === "thinking"
      ? "Working on it…"
      : phase === "hearing"
        ? "Listening…"
        : phase === "waiting"
          ? "Listening for “Hey Bloom”"
          : null

  return (
    <>
      {open && (
        <section
          aria-label="Bloom assistant"
          className="fixed inset-x-3 bottom-40 z-30 ml-auto grid max-w-sm animate-in gap-3 rounded-2xl border bg-card p-4 shadow-lift duration-200 zoom-in-95 fade-in md:right-6 md:bottom-24 md:left-auto md:w-96"
        >
          <header className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-full bg-bloom text-white">
              <Sparkles className="size-3.5" aria-hidden="true" />
            </span>
            <h2 className="text-sm font-semibold">Bloom</h2>
            {status && (
              <span className="text-xs text-muted-foreground">{status}</span>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="ml-auto size-8"
              onClick={() => setOpen(false)}
              aria-label="Close Bloom"
            >
              <X />
            </Button>
          </header>

          <div aria-live="polite" className="grid gap-1.5 text-sm">
            {heard && phase === "thinking" && (
              <p className="text-muted-foreground">“{heard}”</p>
            )}
            {items.map((item, i) => (
              <p key={i} className="flex items-start gap-2">
                <span
                  className={cn(
                    "flex-1",
                    item.undone && "line-through opacity-60",
                  )}
                >
                  {item.text}
                </span>
                {item.undo && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 shrink-0 px-2"
                    onClick={() => undo(i)}
                    disabled={pending || item.undone}
                    aria-label={
                      item.undone
                        ? `Undone: ${item.text}`
                        : `Undo: ${item.text}`
                    }
                  >
                    <Undo2 aria-hidden="true" />
                    {item.undone ? "Undone" : "Undo"}
                  </Button>
                )}
              </p>
            ))}
            {notes.map((note, i) => (
              <p key={`n${i}`} className="text-muted-foreground">
                {note}
              </p>
            ))}
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            {items.length === 0 &&
              notes.length === 0 &&
              !error &&
              phase !== "thinking" && (
                <p className="text-muted-foreground">
                  Try “Spent 1500 on lunch”, “Remind me to call the bank
                  tomorrow”, “I went for my walk” or “Plan my day”.
                </p>
              )}
          </div>

          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              handle(text)
            }}
          >
            <label htmlFor={inputId} className="sr-only">
              Ask Bloom
            </label>
            <Input
              id={inputId}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Ask Bloom…"
              maxLength={500}
              disabled={pending}
              autoComplete="off"
              className="min-w-0 flex-1"
            />
            {supported && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-10 shrink-0"
                onClick={listenOnce}
                disabled={pending || phase === "hearing"}
                aria-label="Speak to Bloom"
              >
                <Mic />
              </Button>
            )}
            <Button
              type="submit"
              size="icon"
              className="size-10 shrink-0"
              disabled={pending || text.trim().length < 2}
              aria-label="Send to Bloom"
            >
              <Send />
            </Button>
          </form>

          {supported ? (
            <label
              htmlFor={handsFreeId}
              className="flex items-start gap-2 text-xs text-muted-foreground"
            >
              <input
                id={handsFreeId}
                type="checkbox"
                checked={handsFree}
                onChange={(e) => toggleHandsFree(e.target.checked)}
                className="mt-0.5 size-4 accent-primary"
              />
              <span>
                Hands-free: listen for “Hey Bloom” while DayBloom is open. Your
                browser&apos;s speech service hears everything said while this
                is on.
              </span>
            </label>
          ) : (
            <p className="text-xs text-muted-foreground">
              Voice works in Chrome, Edge and Safari. You can still type here.
            </p>
          )}
        </section>
      )}

      <Button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={
          phase === "waiting"
            ? "Bloom assistant (listening for “Hey Bloom”)"
            : "Bloom assistant"
        }
        className="fixed right-4 bottom-24 z-30 size-12 rounded-full bg-bloom p-0 text-white shadow-lift hover:opacity-95 md:right-6 md:bottom-6"
      >
        <Sparkles className="size-5" aria-hidden="true" />
        {(phase === "waiting" || phase === "hearing") && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-card bg-primary motion-safe:animate-pulse"
          />
        )}
      </Button>
    </>
  )
}
