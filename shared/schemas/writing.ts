import { z } from "zod";
import { listOf, requiredText } from "./fields";

// No draft flag: a post's publish status replaces it.
export const writingSchema = z.object({
  title: requiredText,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
  tags: listOf(requiredText).default([]),
  excerpt: requiredText,
});

export type WritingData = z.infer<typeof writingSchema>;
