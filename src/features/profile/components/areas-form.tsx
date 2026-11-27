"use client"

import { useActionState } from "react"

import { FormMessage } from "@/components/form/form-message"
import { Button } from "@/components/ui/button"
import { idleState } from "@/lib/action-state"
import type { ModuleKey } from "@/lib/modules"

import { saveAreas } from "../actions"
import { AreaChoices } from "./area-choices"

/** Settings → Your areas. */
export function AreasForm({ hidden }: { hidden: ModuleKey[] }) {
  const [state, formAction, pending] = useActionState(saveAreas, idleState)
  return (
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <AreaChoices hidden={hidden} legend="Show these areas" />
      <Button
        type="submit"
        className="h-10 justify-self-start px-4"
        disabled={pending}
      >
        {pending ? "Saving…" : "Save your areas"}
      </Button>
    </form>
  )
}
