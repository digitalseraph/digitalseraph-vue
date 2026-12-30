import { z } from "zod";
import { requiredGroup, requiredText } from "./fields";
import { THEME_IDS } from "../themeIds";

export const siteSchema = z.object({
  theme: z.enum(THEME_IDS, "Must be one of the themes in the list").default("default"),
  // Not a default: a site that never chose offers every theme, also one that is added later.
  themes: z.array(z.enum(THEME_IDS, "Must be one of the themes in the list")).optional(),
  board: requiredGroup({
    name: requiredText,
    title: requiredText,
    status: requiredText,
  }),
});

export type SiteData = z.infer<typeof siteSchema>;
