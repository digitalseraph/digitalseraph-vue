import { createError, defineEventHandler } from "h3";
import { baseQuerySchema, parseQuery, reply } from "../../../utils/adminBodies";
import { discardDraft } from "../../../utils/adminRepo";
import { readContentRef } from "../../../utils/contentRefParam";
import { useDb } from "../../../utils/db";

export default defineEventHandler(async (event) => {
  const ref = readContentRef(event);
  const query = parseQuery(event, baseQuerySchema);
  if (!query.ok) return query.response;

  const result = await discardDraft(useDb(event), ref, query.data.base);
  if (result === "ok") return { ok: true };
  if (result === "not-found") throw createError({ statusCode: 404 });
  return reply(event, 409, { ok: false, reason: result });
});
