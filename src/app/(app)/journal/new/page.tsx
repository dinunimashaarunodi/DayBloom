import type { Metadata } from "next"
import { Suspense } from "react"

import { BackLink } from "@/components/layout/back-link"
import { PageHeader } from "@/components/layout/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { createEntry } from "@/features/journal/actions"
import { WritingCoach } from "@/features/assistant/components/writing-coach"
import { EntryForm } from "@/features/journal/components/entry-form"
import { writingPrompt } from "@/features/journal/logic"
import { learnerLanguages } from "@/features/journal/dictation"
import { getLanguagesOverview } from "@/features/languages/queries"
import { getProfile } from "@/features/profile/queries"
import { getUserToday } from "@/features/tasks/queries"
import { isLocalDate } from "@/lib/dates/local-date"

export const metadata: Metadata = { title: "New entry" }

export default function NewEntryPage({
  searchParams,
}: PageProps<"/journal/new">) {
  return (
    <>
      <BackLink href="/journal" label="Journal" />
      <PageHeader title="New entry" />
      <div className="max-w-2xl">
        <Suspense fallback={<Skeleton className="h-80" />}>
          <NewEntry searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  )
}

/** `?date=` (from a History day) preselects that day; future days aren't allowed. */
async function NewEntry({
  searchParams,
}: Pick<PageProps<"/journal/new">, "searchParams">) {
  const { date } = await searchParams
  const [{ today }, { languages }, profile] = await Promise.all([
    getUserToday(),
    getLanguagesOverview(),
    getProfile(),
  ])
  const active = languages.filter((l) => !l.archived)
  const day = isLocalDate(date) && date <= today ? date : today

  return (
    <EntryForm
      action={createEntry}
      submitLabel="Save entry"
      today={today}
      date={day}
      prompt={writingPrompt(day)}
      languages={learnerLanguages(active.map((l) => l.name))}
      coach={
        profile.aiEnabled &&
        active.length > 0 && (
          <WritingCoach
            fieldId="body"
            languages={active.map(({ id, name }) => ({ id, name }))}
          />
        )
      }
    />
  )
}
