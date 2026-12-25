import "server-only"

import { ApiError, FinishReason, GoogleGenAI } from "@google/genai"
import type { z } from "zod"

import { toResponseSchema } from "./json-schema"

// The only place that talks to the AI provider (Google Gemini). Server-only:
// the API key (GEMINI_API_KEY) must never reach the browser or a
// NEXT_PUBLIC_* variable.

/**
 * One model for every AI helper; GEMINI_MODEL overrides it. Flash-Lite
 * answered in ~4 s on the free plan (2026-12-25); larger Flash models took
 * minutes or timed out there.
 */
export const AI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"

/** A helper gives up after this long and asks the person to try again. */
const TIMEOUT_MS = 45_000

export type AiFailure = "not_configured" | "refused" | "invalid" | "unavailable"

export class AiError extends Error {
  constructor(readonly reason: AiFailure) {
    super(`AI request failed: ${reason}`)
  }
}

/** Whether this server has a Gemini API key at all. */
export function isAiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY)
}

let client: GoogleGenAI | null = null
function getClient(): GoogleGenAI {
  if (!isAiConfigured()) throw new AiError("not_configured")
  client ??= new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    // Only the E2E tests set this, to point at tests/support/fake-gemini.mjs.
    httpOptions: process.env.GEMINI_BASE_URL
      ? { baseUrl: process.env.GEMINI_BASE_URL }
      : undefined,
  })
  return client
}

const BLOCKED = new Set<string>([
  FinishReason.SAFETY,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.BLOCKLIST,
  FinishReason.SPII,
  FinishReason.RECITATION,
])

/**
 * Asks Gemini for JSON matching `schema` (structured output), then checks the
 * reply against the schema again: a blocked or malformed reply throws an
 * AiError, never reaches the app.
 */
export async function askForJson<Schema extends z.ZodType>({
  schema,
  system,
  prompt,
}: {
  schema: Schema
  system: string
  prompt: string
}): Promise<z.infer<Schema>> {
  let response
  try {
    response = await getClient().models.generateContent({
      model: AI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: system,
        responseMimeType: "application/json",
        responseJsonSchema: toResponseSchema(schema),
        httpOptions: { timeout: TIMEOUT_MS },
      },
    })
  } catch (error) {
    if (error instanceof AiError) throw error
    if (error instanceof ApiError) {
      console.error("Gemini API error", error.status, error.message)
    } else {
      console.error("Gemini request failed", error)
    }
    throw new AiError("unavailable")
  }

  const finish = response.candidates?.[0]?.finishReason
  if (response.promptFeedback?.blockReason || (finish && BLOCKED.has(finish))) {
    throw new AiError("refused")
  }
  try {
    const parsed = schema.safeParse(JSON.parse(response.text ?? ""))
    if (parsed.success) return parsed.data
  } catch {
    // Not JSON: handled below.
  }
  throw new AiError("invalid")
}
