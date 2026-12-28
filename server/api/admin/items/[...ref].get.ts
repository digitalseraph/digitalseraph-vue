import { createError, defineEventHandler } from "h3";
import type { EditableItem } from "../../../../shared/types/admin";
import { getEditable } from "../../../utils/adminRepo";
import { readContentRef } from "../../../utils/contentRefParam";
import { useDb } from "../../../utils/db";

export default defineEventHandler(async (event): Promise<EditableItem> => {
  const item = await getEditable(useDb(event), readContentRef(event));
  if (!item) throw createError({ statusCode: 404 });
  return item;
});
