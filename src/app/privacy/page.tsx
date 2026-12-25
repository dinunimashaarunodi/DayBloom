import type { Metadata } from "next"
import Link from "next/link"

import { Logo } from "@/components/layout/logo"

export const metadata: Metadata = {
  title: "Privacy",
  description: "What DayBloom stores, why, and how to delete it.",
}

const UPDATED = "19 October 2026"

/**
 * Plain-language privacy notice. Keep it in sync with what the app actually
 * does. It is not legal advice; have it reviewed before a public launch.
 */
export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 md:py-16">
      <div className="mb-10">
        <Logo />
      </div>
      <article className="grid gap-8 text-[15px] leading-relaxed">
        <header className="grid gap-2">
          <h1 className="text-3xl font-semibold">Privacy</h1>
          <p className="text-sm text-muted-foreground">
            Last updated {UPDATED}
          </p>
          <p>
            DayBloom is a personal space for planning your days and noticing
            your progress. Your data is yours. We collect only what the app
            needs to work, we never sell it, and you can download or delete it
            at any time.
          </p>
        </header>

        <PrivacySection title="What we store">
          <ul className="grid list-disc gap-1.5 pl-5">
            <li>
              <strong>Your account:</strong> email address, a securely hashed
              password, and your name if you choose to add one.
            </li>
            <li>
              <strong>Your settings:</strong> your timezone, so your day starts
              and ends at your midnight, your currency if you use Finance, which
              areas you chose to hide, when you finished the welcome steps, and
              whether AI helpers are on.
            </li>
            <li>
              <strong>What you create:</strong> tasks and repeating tasks,
              calendar events, daily reflections (mood, energy and notes) and
              the daily history built from them, income and expenses with their
              categories and budgets, habits with their check-ins, focus
              sessions, workouts, goals with their milestones, language practice
              and vocabulary, journal entries, and monthly reflections you ask
              the AI helper to write. Deleting a journal entry removes it
              immediately.
            </li>
            <li>
              <strong>On your device:</strong> your theme choice, (if you
              install the app) a small offline notice page, and, only while
              you&apos;re offline, new tasks, ticks and habit check-ins waiting
              to be sent. They&apos;re removed from the device as soon as
              they&apos;re saved.
            </li>
            <li>
              <strong>Achievements:</strong> worked out from the data above; we
              only store which unlocked achievements you have already seen.
            </li>
            <li>
              <strong>AI usage:</strong> if you use AI helpers, the time and
              kind of each request (not what was sent), for the daily limit.
            </li>
          </ul>
        </PrivacySection>

        <PrivacySection title="How it is protected">
          <p>
            Your data is stored with Supabase, our database and sign-in
            provider, in their South Asia (Mumbai) region. Every table is locked
            so that each account can only read and change its own rows.
            Connections are encrypted.
          </p>
        </PrivacySection>

        <PrivacySection title="Cookies and local storage">
          <p>
            We use cookies only to keep you signed in. Your light or dark theme
            choice is saved in your browser&apos;s local storage. There are no
            advertising or tracking cookies, and no third-party analytics.
          </p>
        </PrivacySection>

        <PrivacySection title="Emails">
          <p>
            We email you only for your account: confirming your address and
            resetting your password.
          </p>
        </PrivacySection>

        <PrivacySection title="Reminders">
          <p>
            Reminders are off unless you turn them on. If you do, we store your
            chosen times and, for each device you turn them on for, the address
            your browser gives us for notifications. Reminders are delivered by
            your browser&apos;s notification service (for example Google, Apple
            or Mozilla). They contain only a short message, such as how many
            tasks you have planned, which habits are still open, or your
            week&apos;s totals. Turning them off on a device deletes its
            address. Each reminder is also kept in your in-app notification list
            (the bell) until you dismiss it.
          </p>
        </PrivacySection>

        <PrivacySection title="Voice typing">
          <p>
            In the journal you can speak instead of type. This uses your
            browser&apos;s own speech recognition: while the microphone is on,
            your browser sends the audio to its speech service (for example
            Google for Chrome, or Apple for Safari) and gives us back the text.
            DayBloom never receives or stores the audio, only the words you
            choose to save in your entry.
          </p>
        </PrivacySection>

        <PrivacySection title="AI helpers">
          <p>
            AI helpers are off unless you turn them on in Settings. They use
            Gemini, an AI model run by Google, and only send what each one
            needs:
          </p>
          <ul className="grid list-disc gap-1.5 pl-5">
            <li>
              <strong>Bloom, the assistant:</strong> what you said or typed,
              today&apos;s date, and the names of your open tasks, habits,
              finance categories and languages. Asking it to plan your day also
              sends today&apos;s task priorities, events and the habits still to
              do. What it adds or ticks off is saved straight away, and each
              result has Undo.
            </li>
            <li>
              <strong>Voice:</strong> speaking to Bloom uses your browser&apos;s
              own speech recognition (in Chrome, that is Google&apos;s speech
              service). With hands-free &ldquo;Hey Bloom&rdquo; on, the browser
              listens, and sends sound to that service, the whole time DayBloom
              is open. Hands-free is off unless you turn it on, on each device.
              Spoken replies are made by your device.
            </li>
            <li>
              <strong>Language coach</strong> (Journal): the text of the entry
              you&apos;re writing and the name of the language, when you press
              its button.
            </li>
            <li>
              <strong>Month reflection</strong> (Bloom report): that
              month&apos;s totals only (for example tasks finished, check-ins
              and your most kept habit). The reflection is saved with your data.
            </li>
          </ul>
          <p>
            We keep a count of your AI requests for each day (not their content)
            to apply a daily limit.
          </p>
          <p>
            DayBloom uses Google&apos;s free Gemini API plan. Under
            Google&apos;s terms for that plan, Google may use what is sent to
            improve its products, and people at Google may read it. Don&apos;t
            use the AI helpers for anything you wouldn&apos;t want shared that
            way, and leave them off if you&apos;d rather nothing is sent.
          </p>
        </PrivacySection>

        <PrivacySection title="Downloading your data">
          <p>
            In Settings, under &ldquo;Your data&rdquo;, you can download
            everything you have stored as one JSON file, or parts of it as CSV
            files for spreadsheets. Only you can download your data.
          </p>
        </PrivacySection>

        <PrivacySection title="Deleting your data">
          <p>
            You can delete your account at any time in{" "}
            <Link
              href="/settings"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Settings
            </Link>
            . This immediately and permanently removes your account and
            everything in it.
          </p>
        </PrivacySection>

        <PrivacySection title="Questions">
          <p>
            If you have a question about your data, contact the person who runs
            this DayBloom service.
          </p>
        </PrivacySection>
      </article>
    </main>
  )
}

function PrivacySection({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="grid gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}
