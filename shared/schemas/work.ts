import { z } from "zod";

export const workSchema = z.object({
  title: z.string(),
  year: z.number(),
  role: z.string(),
  stack: z.array(z.string()),
  cover: z.string().optional(),
  featured: z.boolean().default(false),
  summary: z.string(),
  links: z.object({
    live: z.string().optional(),
    repo: z.string().optional(),
    writeup: z.string().optional(),
  }).optional(),
});

export type WorkData = z.infer<typeof workSchema>;
