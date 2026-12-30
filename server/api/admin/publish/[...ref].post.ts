import { createError, defineEventHandler } from "h3";
import { toIssues } from "../../../../shared/issues";
import type { PublishRefusal, PublishResponse } from "../../../../shared/types/admin";
import { parseBody, publishBodySchema, reply } from "../../../utils/adminBodies";
import { readContentRef } from "../../../utils/contentRefParam";
import { useDb } from "../../../utils/db";
import { publish } from "../../../utils/publish";

// Changes the live site on the next request: the write gives the published content a new version (contentVersion).
export default defineEventHandler(async (event) => {
  const ref = readContentRef(event);
  const body = await parseBody(event, publishBodySchema);
  if (!body.ok) return body.response;

  const result = await publish(useDb(event), ref, new Date(), body.data.base);
  if (!result.ok) {
    if (result.reason === "not-found") throw createError({ statusCode: 404 });
    if (result.reason === "invalid") return reply(event, 422, { issues: toIssues(result.issues) });
    return reply(event, 409, { ok: false, reason: result.reason } satisfies PublishRefusal);
  }

  return { ok: true, publishedAt: result.publishedAt.getTime() } satisfies PublishResponse;
});
