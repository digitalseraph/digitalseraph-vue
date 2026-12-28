import { z } from "zod";

// No draft flag: a post's publish status replaces it.
export const writingSchema = z.object({
  title: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
  tags: z.array(z.string()).default([]),
  excerpt: z.string(),
});

export type WritingData = z.infer<typeof writingSchema>;
