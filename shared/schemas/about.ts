import { z } from "zod";
import { requiredText } from "./fields";

// The summary is the Living type hero lead.
// The portrait is shown on the About page in every theme.
export const aboutSchema = z.object({
  title: requiredText,
  summary: requiredText,
  // An empty src must fail validation, not render a broken image.
  portrait: z.object({
    src: requiredText,
    alt: requiredText,
  }).optional(),
});

export type AboutData = z.infer<typeof aboutSchema>;
