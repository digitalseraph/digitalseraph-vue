import { defineEventHandler } from "h3";
import type { SaveDraftResult } from "../../../../shared/types/admin";
import { parseBody, reply, saveDraftBodySchema } from "../../../utils/adminBodies";
import { saveDraft } from "../../../utils/adminRepo";
import { readContentRef } from "../../../utils/contentRefParam";
import { useDb } from "../../../utils/db";

const STATUS = { conflict: 409, "not-found": 404 } as const;

export default defineEventHandler(async (event) => {
  const ref = readContentRef(event);
  const body = await parseBody(event, saveDraftBodySchema);
  if (!body.ok) return body.response;

  const result: SaveDraftResult = await saveDraft(useDb(event), ref, body.data);
  return result.ok ? result : reply(event, STATUS[result.reason], result);
});
