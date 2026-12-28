import { createError, defineEventHandler } from "h3";
import { getResume } from "../../utils/contentRepo";
import { useDb } from "../../utils/db";

export default defineEventHandler(async (event) => {
  const item = await getResume(useDb(event));
  if (!item) throw createError({ statusCode: 404 });
  return item;
});
