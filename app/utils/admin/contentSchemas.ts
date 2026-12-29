import type { z } from "zod";
import { aboutSchema, resumeSchema, siteSchema, workSchema, writingSchema } from "#shared/schemas";
import type { ContentType } from "#shared/types/content";

export const CONTENT_SCHEMAS: Readonly<Record<ContentType, z.ZodObject>> = {
  about: aboutSchema,
  work: workSchema,
  writing: writingSchema,
  site: siteSchema,
  resume: resumeSchema,
};
