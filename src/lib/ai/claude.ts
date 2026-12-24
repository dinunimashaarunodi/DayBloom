import "server-only"

import Anthropic from "@anthropic-ai/sdk"
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod"
import type { z } from "zod"

// The only place that talks to the Claude API. Server-only: the API key
// (ANTHROPIC_API_KEY) must never reach the browser or a NEXT_PUBLIC_* variable.

/** One model for every AI helper. Change it here. */
export const AI_MODEL = "claude-opus-5-5"

export type AiFailure = "not_configured" | "refused" | "invalid" | "unavailable"

export class AiError extends Error {
  constructor(readonly reason: AiFailure) {
    super(`AI request failed: ${reason}`)
  }
}

/** Whether this server has Claude credentials at all. */
export function isAiConfigured(): boolean {
  return Boolean(
    process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN,
  )
}

let client: Anthropic | null = null
function getClient(): Anthropic {
  if (!isAiConfigured()) throw new AiError("not_configured")
  // Reads ANTHROPIC_API_KEY (and ANTHROPIC_BASE_URL in tests) from the env.
  client ??= new Anthropic()
  return client
}

/**
 * Asks Claude for JSON matching `schema` (structured outputs). A refusal is
 * retried on a fallback model by the API itself; if the chain still refuses,
 * or the reply doesn't match the schema, this throws an AiError.
 */
export async function askForJson<Schema extends z.ZodType>({
  schema,
  system,
  prompt,
  effort = "low",
}: {
  schema: Schema
  system: string
  prompt: string
  effort?: "low" | "medium" | "high"
}): Promise<z.infer<Schema>> {
  let response
  try {
    response = await getClient().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content: prompt }],
      output_config: { effort, format: zodOutputFormat(schema) },
    })
  } catch (error) {
    if (error instanceof AiError) throw error
    if (error instanceof Anthropic.APIError) {
      console.error("Claude API error", error.status, error.message)
      throw new AiError("unavailable")
    }
    // The reply didn't parse against the schema, or the network failed.
    console.error("Claude request failed", error)
    throw new AiError("invalid")
  }
  if (response.stop_reason === "refusal") throw new AiError("refused")
  if (response.parsed_output == null) throw new AiError("invalid")
  return response.parsed_output as z.infer<Schema>
}
