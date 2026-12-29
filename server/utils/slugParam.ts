import { createError, getRouterParam, type H3Event } from "h3";
import { SLUG_PATTERN } from "../../shared/itemRules";

/** The `slug` route param; anything that is not a well-formed slug is a 404, before any query. */
export function readSlug(event: H3Event): string {
  const slug = getRouterParam(event, "slug");
  if (!slug || !SLUG_PATTERN.test(slug)) throw createError({ statusCode: 404 });
  return slug;
}
