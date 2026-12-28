import { createError, getRouterParam, type H3Event } from "h3";

export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,99}$/;

/** The `slug` route param; anything that is not a well-formed slug is a 404, before any query. */
export function readSlug(event: H3Event): string {
  const slug = getRouterParam(event, "slug");
  if (!slug || !SLUG_PATTERN.test(slug)) throw createError({ statusCode: 404 });
  return slug;
}
