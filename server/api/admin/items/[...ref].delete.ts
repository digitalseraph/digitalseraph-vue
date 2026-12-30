import { createError, defineEventHandler } from "h3";
import type { DeleteResponse } from "../../../../shared/types/admin";
import { deleteItem } from "../../../utils/adminRepo";
import { readItemRef } from "../../../utils/contentRefParam";
import { useDb } from "../../../utils/db";

export default defineEventHandler(async (event): Promise<DeleteResponse> => {
  const { type, slug } = readItemRef(event);
  if (!(await deleteItem(useDb(event), type, slug))) throw createError({ statusCode: 404 });
  return { ok: true };
});
