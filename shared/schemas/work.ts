import { z } from "zod";
import { listOf, requiredNumber, requiredText } from "./fields";

// Keeps javascript: and other schemes out of the public links. A browser reads a second slash, or a
// backslash, as the start of another host, and drops tabs and newlines, so a path allows none of them.
const SITE_PATH = /^\/(?![/\\])\S*$/;
const WEB_URL = /^https?:\/\/\S+$/i;

const linkSchema = z
  .string()
  .refine(
    (link) => SITE_PATH.test(link) || (WEB_URL.test(link) && URL.canParse(link)),
    "link must be an http:// or https:// URL, or a path that starts with one /",
  );

export const workSchema = z.object({
  title: requiredText,
  year: requiredNumber,
  role: requiredText,
  stack: listOf(requiredText),
  cover: z.string().optional(),
  featured: z.boolean().default(false),
  summary: requiredText,
  links: z.object({
    live: linkSchema.optional(),
    repo: linkSchema.optional(),
    writeup: linkSchema.optional(),
  }).optional(),
});

export type WorkData = z.infer<typeof workSchema>;
