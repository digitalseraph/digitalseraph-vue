import { z } from "zod";
import { listOf, requiredGroup, requiredNumber, requiredText } from "./fields";

export const resumeSchema = z.object({
  header: requiredGroup({
    name: requiredText,
    title: requiredText,
    subtitle: z.string().optional(),
    location: requiredText,
    email: requiredText,
    github: requiredText,
    linkedin: requiredText,
  }),
  summary: requiredText,
  experience: listOf(z.object({
    role: requiredText,
    company: requiredText,
    location: requiredText,
    start: requiredText,
    end: requiredText,
    bullets: listOf(requiredText),
    tech: listOf(requiredText),
    freelance: z.boolean().optional(),
  })),
  education: listOf(z.object({
    school: requiredText,
    location: requiredText,
    degree: requiredText,
    field: z.string().optional(),
    year: requiredNumber,
  })),
  certifications: listOf(z.object({
    name: requiredText,
    code: z.string().optional(),
    issued: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/, "issued must be YYYY-MM or YYYY-MM-DD"),
  })),
  skills: listOf(z.object({
    group: requiredText,
    items: listOf(requiredText),
  })),
  contact: requiredGroup({
    email: requiredText,
    github: requiredText,
    linkedin: requiredText,
  }),
});

export type ResumeData = z.infer<typeof resumeSchema>;
