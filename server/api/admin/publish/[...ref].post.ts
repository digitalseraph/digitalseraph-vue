import { createError, defineEventHandler } from "h3";
import type { PublishResponse } from "../../../../shared/types/admin";
import { parseBody, publishBodySchema, reply, toIssues } from "../../../utils/adminBodies";
import { purgeAfterWrite } from "../../../utils/adminPurge";
import { readContentRef } from "../../../utils/contentRefParam";
import { useDb } from "../../../utils/db";
import { publish } from "../../../utils/publish";
import type { PurgeEnv } from "../../../utils/purgeSiteCache";

// The only route that changes the live site. A failed or unconfigured purge is reported, never an error.
export default defineEventHandler(async (event) => {
  const ref = readContentRef(event);
  const body = await parseBody(event, publishBodySchema);
  if (!body.ok) return body.response;

  const result = await publish(useDb(event), ref, new Date(), body.data.base);
  if (!result.ok) {
    if (result.reason === "not-found") throw createError({ statusCode: 404 });
    if (result.reason === "invalid") return reply(event, 422, { issues: toIssues(result.issues) });
    return reply(event, 409, { ok: false, reason: result.reason });
  }

  const purge = await purgeAfterWrite(event.context.cloudflare?.env as PurgeEnv);
  return { ok: true, publishedAt: result.publishedAt.getTime(), purge } satisfies PublishResponse;
});
