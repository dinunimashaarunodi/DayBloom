import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Suspense } from "react"

import { Logo } from "@/components/layout/logo"
import { Skeleton } from "@/components/ui/skeleton"
import { WelcomeFlow } from "@/features/profile/components/welcome-flow"
import { getProfile } from "@/features/profile/queries"

export const metadata: Metadata = { title: "Welcome" }

/** Shown once to new accounts (Today sends them here), outside the app shell. */
export default function WelcomePage() {
  return (
    <div className="flex min-h-dvh flex-col items-center px-4 py-8 sm:py-12">
      <div className="grid w-full max-w-2xl gap-6">
        <Logo href="/welcome" />
        <main className="surface p-5 sm:p-8">
          <Suspense fallback={<Skeleton className="h-96" />}>
            <Welcome />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

async function Welcome() {
  const profile = await getProfile()
  // Already welcomed (finished or skipped): straight to the day.
  if (profile.onboardedAt !== null) redirect("/today")
  return <WelcomeFlow name={profile.displayName} />
}
