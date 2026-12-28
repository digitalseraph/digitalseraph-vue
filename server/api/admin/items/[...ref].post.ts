import { createError, defineEventHandler } from "h3";
import type { EditableItem } from "../../../../shared/types/admin";
import { createBodySchema, parseBody, reply } from "../../../utils/adminBodies";
import { createItem, getEditable } from "../../../utils/adminRepo";
import { readItemRef } from "../../../utils/contentRefParam";
import { useDb } from "../../../utils/db";

// Creates a never-published item with a starter draft; nothing is public until it is published.
export default defineEventHandler(async (event) => {
  const { type, slug } = readItemRef(event);
  const body = await parseBody(event, createBodySchema);
  if (!body.ok) return body.response;

  const db = useDb(event);
  if ((await createItem(db, type, slug, body.data.title)) === "exists") {
    return reply(event, 409, { ok: false, reason: "exists" });
  }
  const item: EditableItem | null = await getEditable(db, { type, slug });
  if (!item) throw createError({ statusCode: 404 });
  return reply(event, 201, item);
});
