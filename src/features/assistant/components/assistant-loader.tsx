import { getProfile } from "@/features/profile/queries"
import { isAiConfigured } from "@/lib/ai/gemini"

import { Assistant } from "./assistant"

/** Shows Bloom only when AI helpers are on (and this server has a key). */
export async function AssistantLoader() {
  const profile = await getProfile()
  if (!profile.aiEnabled || !isAiConfigured()) return null
  return <Assistant />
}
