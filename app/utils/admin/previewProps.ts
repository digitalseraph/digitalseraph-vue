import { aboutSchema, workSchema, writingSchema } from "#shared/schemas";
import type { PreviewView } from "#shared/types/admin";
import type { ContentRef, ContentType, MinimarkBody } from "#shared/types/content";

type Data = Record<string, unknown>;

const SCHEMAS = { about: aboutSchema, work: workSchema, writing: writingSchema };

/** The data as a publish would store it, or null when it is not valid. */
export function validData(type: ContentType, data: Data): Data | null {
  if (type === "site" || type === "resume") return null;
  return SCHEMAS[type].safeParse(data).data ?? null;
}

/** What the public page of an item passes to its view; null while there is no valid data to show. */
export function previewProps(
  ref: ContentRef,
  data: Data,
  body: MinimarkBody,
  lastValid: Data | null,
): { view: PreviewView; props: Data } | null {
  const shown = validData(ref.type, data) ?? lastValid;
  if (!shown) return null;
  if (ref.type === "about") return { view: "about", props: { about: { ...shown, body } } };
  if (ref.type !== "work" && ref.type !== "writing") return null;

  const stem = `${ref.type}/${ref.slug}`;
  const item = { ...shown, id: stem, stem, body };
  return ref.type === "work" ? { view: "workDetail", props: { project: item } } : { view: "post", props: { post: item } };
}
