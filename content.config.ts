import { defineCollection, defineContentConfig, z } from "@nuxt/content";
import { aboutSchema, resumeSchema, siteSchema, workSchema, writingSchema } from "./shared/schemas";

// Drafts live in writing/_drafts/. @nuxt/content writes every collection row into the
// public static SQL dump, so production builds must not index them at all.
const isProduction = process.env.NODE_ENV === "production";

export default defineContentConfig({
  collections: {
    about: defineCollection({ type: "page", source: "about.md", schema: aboutSchema }),
    work: defineCollection({ type: "page", source: "work/*.md", schema: workSchema }),
    writing: defineCollection({
      type: "page",
      source: {
        include: "writing/**/*.md",
        exclude: isProduction ? ["writing/_drafts/**"] : [],
      },
      // Removed with the file-based content in Task 10; status replaces draft in the database.
      schema: writingSchema.extend({ draft: z.boolean().default(false) }),
    }),
    site: defineCollection({ type: "data", source: "site.yml", schema: siteSchema }),
    resume: defineCollection({ type: "data", source: "resume.yml", schema: resumeSchema }),
  },
});
