import { createError, defineEventHandler } from "h3";
import type { DeleteResponse } from "../../../../shared/types/admin";
import { purgeAfterWrite } from "../../../utils/adminPurge";
import { deleteItem } from "../../../utils/adminRepo";
import { readItemRef } from "../../../utils/contentRefParam";
import { useDb } from "../../../utils/db";
import type { PurgeEnv } from "../../../utils/purgeSiteCache";

// Only a published item was ever visible, so only its removal needs a purge.
export default defineEventHandler(async (event): Promise<DeleteResponse> => {
  const { type, slug } = readItemRef(event);
  const { deleted, wasPublished } = await deleteItem(useDb(event), type, slug);
  if (!deleted) throw createError({ statusCode: 404 });
  const env = event.context.cloudflare?.env as PurgeEnv;
  return { ok: true, purge: wasPublished ? await purgeAfterWrite(env) : null };
});
