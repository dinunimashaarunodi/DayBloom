"use client"

import { ArrowRight, Check, Sparkles, X } from "lucide-react"
import Link from "next/link"
import { useId, useState, useTransition } from "react"

import { DashboardCard } from "@/components/layout/dashboard-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { LocalDate } from "@/lib/dates/local-date"

import { saveQuickAdd, understandQuickAdd } from "../actions"
import { describeProposal, proposalHref, type Proposal } from "../logic"

const OFFLINE = "You seem to be offline. Please try again."

/**
 * "Tell DayBloom": type a note, see what it understood, then confirm.
 * Nothing is saved until the person presses "Add it".
 */
export function QuickAddAssistant({ today }: { today: LocalDate }) {
  const inputId = useId()
  const [note, setNote] = useState("")
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [message, setMessage] = useState<{
    tone: "error" | "success"
    text: string
    href?: string
  } | null>(null)
  const [pending, startTransition] = useTransition()

  function understand(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    setProposal(null)
    startTransition(async () => {
      try {
        const result = await understandQuickAdd(note)
        if ("error" in result) setMessage({ tone: "error", text: result.error })
        else setProposal(result.proposal)
      } catch {
        setMessage({ tone: "error", text: OFFLINE })
      }
    })
  }

  function confirm() {
    if (!proposal) return
    startTransition(async () => {
      try {
        const result = await saveQuickAdd(proposal)
        if (result.error) {
          setMessage({ tone: "error", text: result.error })
          return
        }
        setMessage({
          tone: "success",
          text: `Added. ${describeProposal(proposal, today)}`,
          href: proposalHref(proposal),
        })
        setProposal(null)
        setNote("")
      } catch {
        setMessage({ tone: "error", text: OFFLINE })
      }
    })
  }

  return (
    <DashboardCard title="Tell DayBloom" icon={Sparkles} accent="lavender">
      <form onSubmit={understand} className="flex flex-wrap gap-2">
        <label htmlFor={inputId} className="sr-only">
          What would you like to add?
        </label>
        <Input
          id={inputId}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="“Spent 1,500 on lunch” or “Call the bank tomorrow”"
          maxLength={300}
          disabled={pending}
          className="min-w-0 flex-1 basis-56"
        />
        <Button
          type="submit"
          disabled={pending || note.trim().length < 2}
          className="h-10"
        >
          <Sparkles aria-hidden="true" />
          {pending && !proposal ? "Thinking…" : "Understand"}
        </Button>
      </form>

      {proposal && (
        <div
          role="group"
          aria-label="Check before adding"
          className="grid animate-in gap-3 rounded-xl border border-primary/40 bg-primary/5 p-3 duration-300 fade-in"
        >
          <p className="text-sm">
            <span className="block text-xs font-medium text-muted-foreground">
              Here&apos;s what I understood:
            </span>
            {describeProposal(proposal, today)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={confirm}
              disabled={pending}
              className="h-9"
            >
              <Check aria-hidden="true" />
              {pending ? "Adding…" : "Add it"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setProposal(null)}
              disabled={pending}
              className="h-9"
            >
              <X aria-hidden="true" />
              Not quite
            </Button>
          </div>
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
          {message.href && (
            <>
              {" "}
              <Link
                href={message.href}
                className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
              >
                See it
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </>
          )}
        </p>
      )}

      <p className="text-xs text-muted-foreground">
        Uses Claude, an AI by Anthropic. Only your note and the names of your
        categories and languages are sent. Check before adding.
      </p>
    </DashboardCard>
  )
}
