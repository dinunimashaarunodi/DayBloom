import { z } from "zod"

/** The note typed into quick add. */
export const quickAddNoteSchema = z
  .string()
  .trim()
  .min(2, "Type a short note, like “Spent 1,500 on lunch”.")
  .max(300, "Keep it under 300 characters.")
