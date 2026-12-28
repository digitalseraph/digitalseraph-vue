import { z } from "zod";

// The summary is the Living type hero lead.
// The portrait is shown on the About page in every theme.
export const aboutSchema = z.object({
  title: z.string(),
  summary: z.string(),
  // min(1): an empty src must fail validation, not render a broken image.
  portrait: z.object({
    src: z.string().min(1),
    alt: z.string().min(1),
  }).optional(),
});

export type AboutData = z.infer<typeof aboutSchema>;
