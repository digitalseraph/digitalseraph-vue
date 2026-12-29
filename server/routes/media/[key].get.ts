import { createError, defineEventHandler, getRouterParam } from "h3";
import { MEDIA_CACHE_CONTROL, MEDIA_KEY_PATTERN, useMedia } from "../../utils/media";

// Public once uploaded, drafts included: keys are unguessable hashes. A stream body is skipped by the
// edge-cache plugin, so these headers stay as set and browsers keep the image a year.
export default defineEventHandler(async (event) => {
  const key = getRouterParam(event, "key") ?? "";
  if (!MEDIA_KEY_PATTERN.test(key)) throw createError({ statusCode: 404, statusMessage: "Not found" });

  const object = await useMedia(event).get(key);
  if (!object) throw createError({ statusCode: 404, statusMessage: "Not found" });

  const headers = new Headers();
  object.writeHttpMetadata(headers as never);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", MEDIA_CACHE_CONTROL);
  headers.set("x-content-type-options", "nosniff");
  return new Response(object.body as never, { headers });
});
