import { z } from "zod";
import { THEME_IDS } from "../themeIds";

export const siteSchema = z.object({
  theme: z.enum(THEME_IDS).default("default"),
  board: z.object({
    name: z.string(),
    title: z.string(),
    status: z.string(),
  }),
});

export type SiteData = z.infer<typeof siteSchema>;
