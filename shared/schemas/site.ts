import { z } from "zod";
import { requiredGroup, requiredText } from "./fields";
import { THEME_IDS } from "../themeIds";

export const siteSchema = z.object({
  theme: z.enum(THEME_IDS, "Must be one of the themes in the list").default("default"),
  board: requiredGroup({
    name: requiredText,
    title: requiredText,
    status: requiredText,
  }),
});

export type SiteData = z.infer<typeof siteSchema>;
