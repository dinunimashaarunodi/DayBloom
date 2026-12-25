// Zod schemas → the JSON Schema subset Gemini's structured output accepts.
// Pure (no server-only import), so it's unit-tested.
import { z } from "zod"

/** Keywords Gemini's `responseJsonSchema` supports (per the SDK docs). */
export const GEMINI_SCHEMA_KEYWORDS = new Set([
  "type",
  "format",
  "title",
  "description",
  "enum",
  "items",
  "prefixItems",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
  "anyOf",
  "oneOf",
  "properties",
  "additionalProperties",
  "required",
  "propertyOrdering",
  "$ref",
  "$defs",
])

/** Zod schema → JSON Schema for Gemini (without the `$schema` key). */
export function toResponseSchema(schema: z.ZodType): Record<string, unknown> {
  const json = { ...(z.toJSONSchema(schema) as Record<string, unknown>) }
  delete json.$schema
  return json
}
