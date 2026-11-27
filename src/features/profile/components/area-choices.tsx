import { Check } from "lucide-react"

import { MODULES, type ModuleKey } from "@/lib/modules"
import { cn } from "@/lib/utils"

/**
 * Checkboxes for the optional areas (form field "shown"). Native inputs,
 * styled as cards; keyboard and screen readers get ordinary checkboxes.
 */
export function AreaChoices({
  hidden,
  legend,
}: {
  hidden: readonly ModuleKey[]
  legend: string
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {MODULES.map((module) => (
          <label
            key={module.key}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
              "hover:bg-muted/60 has-[:checked]:border-primary has-[:checked]:bg-primary/5",
              "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
            )}
          >
            <input
              type="checkbox"
              name="shown"
              value={module.key}
              defaultChecked={!hidden.includes(module.key)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border border-input text-transparent peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground"
            >
              <Check className="size-3.5" />
            </span>
            <span className="grid gap-0.5">
              <span className="text-sm font-medium">{module.label}</span>
              <span className="text-xs text-muted-foreground">
                {module.description}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
