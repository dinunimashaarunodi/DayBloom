// The optional areas of DayBloom. People can hide the ones they don't use
// (profiles.hidden_modules); Today, Tasks, Calendar, History, the Bloom
// report and Settings always stay. Keep the keys in sync with the
// profiles_hidden_modules_known constraint (a DB test compares them).

export const MODULES = [
  {
    key: "habits",
    href: "/habits",
    label: "Habits",
    description: "Small daily routines, with streaks",
  },
  {
    key: "focus",
    href: "/focus",
    label: "Focus",
    description: "Timed sessions for deep work or study",
  },
  {
    key: "workouts",
    href: "/workouts",
    label: "Workouts",
    description: "Log your movement and see your week",
  },
  {
    key: "goals",
    href: "/goals",
    label: "Goals",
    description: "Bigger aims, broken into milestones",
  },
  {
    key: "languages",
    href: "/languages",
    label: "Languages",
    description: "Practice time, vocabulary and flashcards",
  },
  {
    key: "journal",
    href: "/journal",
    label: "Journal",
    description: "Private notes and reflections",
  },
  {
    key: "finance",
    href: "/finance",
    label: "Finance",
    description: "Spending, income and budgets",
  },
  {
    key: "achievements",
    href: "/achievements",
    label: "Achievements",
    description: "Badges for the progress you make",
  },
] as const

export type ModuleKey = (typeof MODULES)[number]["key"]

export const MODULE_KEYS = MODULES.map((m) => m.key) as [
  ModuleKey,
  ...ModuleKey[],
]

export function isModuleKey(value: string): value is ModuleKey {
  return (MODULE_KEYS as readonly string[]).includes(value)
}

/** Whether a page belongs to a hidden area. */
export function isHiddenHref(href: string, hidden: readonly string[]) {
  return MODULES.some(
    (m) =>
      hidden.includes(m.key) &&
      (href === m.href || href.startsWith(`${m.href}/`)),
  )
}
