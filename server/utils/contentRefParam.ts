import { createError, getRouterParam, type H3Event } from "h3";
import { SLUG_PATTERN } from "../../shared/itemRules";
import type { ContentRef } from "../../shared/types/content";

const SINGLETONS = ["about", "site", "resume"] as const;

/**
 * A content ref from its path form: `about`, `site`, `resume`, `work/<slug>` or `writing/<slug>`.
 * Nothing is decoded, so an encoded `%` never reaches the slug pattern and ends as null.
 */
export function parseContentRef(raw: string): ContentRef | null {
  const singleton = SINGLETONS.find((type) => type === raw);
  if (singleton) return { type: singleton };

  const [type, slug, ...rest] = raw.split("/");
  if ((type !== "work" && type !== "writing") || rest.length > 0 || !slug || !SLUG_PATTERN.test(slug)) return null;
  return { type, slug };
}

/** The `ref` catch-all route param; anything that is not a well-formed ref is a 404, before any query. */
export function readContentRef(event: H3Event): ContentRef {
  const ref = parseContentRef(getRouterParam(event, "ref") ?? "");
  if (!ref) throw createError({ statusCode: 404 });
  return ref;
}

/** The ref of a work item or post, for routes that create or delete one; a singleton is a 404. */
export function readItemRef(event: H3Event): Extract<ContentRef, { slug: string }> {
  const ref = readContentRef(event);
  if (!("slug" in ref)) throw createError({ statusCode: 404 });
  return ref;
}
