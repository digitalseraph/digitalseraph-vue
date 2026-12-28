import { defineCollection, defineContentConfig, property, z } from "@nuxt/content";
import { THEME_IDS } from "./app/themes/ids";

// Drafts live in writing/_drafts/. @nuxt/content writes every collection row into the
// public static SQL dump, so production builds must not index them at all.
const isProduction = process.env.NODE_ENV === "production";

export default defineContentConfig({
  collections: {
    about: defineCollection({
      type: "page",
      source: "about.md",
      // The summary is the Living type hero lead.
      // The portrait is shown on the About page in every theme.
      schema: z.object({
        summary: z.string(),
        // min(1): a cleared Studio field must fail the build, not render a broken image.
        // property() is how @nuxt/content attaches Studio editor metadata to a zod 4 schema.
        portrait: z.object({
          src: property(z.string().min(1)).editor({ input: "media" }),
          alt: z.string().min(1),
        }).optional(),
      }),
    }),
    work: defineCollection({
      type: "page",
      source: "work/*.md",
      schema: z.object({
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
      }),
    }),
    writing: defineCollection({
      type: "page",
      source: {
        include: "writing/**/*.md",
        exclude: isProduction ? ["writing/_drafts/**"] : [],
      },
      schema: z.object({
        title: z.string(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
        tags: z.array(z.string()).default([]),
        excerpt: z.string(),
        draft: z.boolean().default(false),
      }),
    }),
    site: defineCollection({
      type: "data",
      source: "site.yml",
      schema: z.object({
        // Descriptions are the field labels in Studio's form.
        theme: z.enum(THEME_IDS).default("default").describe("Default theme for visitors"),
        board: z.object({
          name: z.string().describe("Board line 1: name"),
          title: z.string().describe("Board line 2: title"),
          status: z.string().describe("Board line 3: status"),
        }),
      }),
    }),
    resume: defineCollection({
      type: "data",
      source: "resume.yml",
      schema: z.object({
        header: z.object({
          name: z.string(),
          title: z.string(),
          subtitle: z.string().optional(),
          location: z.string(),
          email: z.string(),
          github: z.string(),
          linkedin: z.string(),
        }),
        summary: z.string(),
        experience: z.array(z.object({
          role: z.string(),
          company: z.string(),
          location: z.string(),
          start: z.string(),
          end: z.string(),
          bullets: z.array(z.string()),
          tech: z.array(z.string()),
          freelance: z.boolean().optional(),
        })),
        education: z.array(z.object({
          school: z.string(),
          location: z.string(),
          degree: z.string(),
          field: z.string().optional(),
          year: z.number(),
        })),
        certifications: z.array(z.object({
          name: z.string(),
          code: z.string().optional(),
          issued: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/, "issued must be YYYY-MM or YYYY-MM-DD"),
        })),
        skills: z.array(z.object({
          group: z.string(),
          items: z.array(z.string()),
        })),
        contact: z.object({
          email: z.string(),
          github: z.string(),
          linkedin: z.string(),
        }),
      }),
    }),
  },
});
