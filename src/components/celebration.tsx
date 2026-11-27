"use client"

import { PartyPopper } from "lucide-react"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"

/** Confetti colours: the module accent inks and gold (tokens, both themes). */
const COLORS = [
  "var(--primary)",
  "var(--gold)",
  "var(--lavender-ink)",
  "var(--peach-ink)",
  "var(--mint-ink)",
  "var(--rose-ink)",
]
const PIECES = 36
const SHOW_MS = 3800

type Piece = {
  left: number
  delay: number
  drift: number
  color: string
  size: number
}

const Context = createContext<(message: string) => void>(() => {})

/** Call `celebrate("…")` to show confetti and a short message. */
export function useCelebrate() {
  return useContext(Context)
}

/**
 * Small, short celebrations for real progress. The message is announced to
 * screen readers; the confetti is skipped when reduced motion is preferred.
 */
export function CelebrationProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string>()
  const [pieces, setPieces] = useState<Piece[]>([])
  const timer = useRef<number | undefined>(undefined)

  const celebrate = useCallback((text: string) => {
    window.clearTimeout(timer.current)
    setMessage(text)
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    setPieces(
      calm
        ? []
        : Array.from({ length: PIECES }, (_, i) => ({
            left: Math.random() * 100,
            delay: Math.random() * 400,
            drift: (Math.random() - 0.5) * 160,
            color: COLORS[i % COLORS.length]!,
            size: 6 + Math.random() * 6,
          })),
    )
    timer.current = window.setTimeout(() => {
      setMessage(undefined)
      setPieces([])
    }, SHOW_MS)
  }, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <Context.Provider value={celebrate}>
      {children}
      {pieces.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
        >
          {pieces.map((p, i) => (
            <span
              key={i}
              className="confetti-piece absolute top-0 rounded-[2px]"
              style={{
                left: `${p.left}%`,
                width: p.size,
                height: p.size * 0.45,
                backgroundColor: p.color,
                animationDelay: `${p.delay}ms`,
                ["--drift" as string]: `${p.drift}px`,
              }}
            />
          ))}
        </div>
      )}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-28 z-[61] flex justify-center px-4 md:bottom-8"
      >
        {message && (
          <p
            role="status"
            className="flex animate-in items-center gap-2 rounded-full bg-bloom px-5 py-3 text-sm font-semibold shadow-lift duration-300 zoom-in-95 fade-in"
          >
            <PartyPopper className="size-4.5" aria-hidden="true" />
            {message}
          </p>
        )}
      </div>
    </Context.Provider>
  )
}

/**
 * Celebrates once when shown (e.g. after achieving a goal). `onceKey` keeps
 * it to once per key on this device, so a reload doesn't repeat it.
 */
export function CelebrateOnce({
  message,
  onceKey,
}: {
  message: string
  onceKey: string
}) {
  const celebrate = useCelebrate()
  useEffect(() => {
    const key = `daybloom-celebrated:${onceKey}`
    try {
      if (localStorage.getItem(key)) return
      localStorage.setItem(key, "1")
    } catch {
      // Storage blocked: celebrate anyway (it may repeat on reload).
    }
    celebrate(message)
  }, [celebrate, message, onceKey])
  return null
}
