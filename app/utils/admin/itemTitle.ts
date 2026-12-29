import type { ContentRef } from "#shared/types/content";

const PAGE_NAMES = { about: "About", resume: "Resume", site: "Site settings" } as const;

/** The heading of an item's editor: the name of a page, or the item's own title, and its slug until there is one. */
export function itemTitle(ref: ContentRef, data?: Record<string, unknown>): string {
  if (!("slug" in ref)) return PAGE_NAMES[ref.type];
  const title = data?.title;
  return typeof title === "string" && title.trim() ? title : ref.slug;
}
