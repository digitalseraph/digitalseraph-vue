import { createError, defineEventHandler } from "h3";
import { getAbout } from "../../utils/contentRepo";
import { useDb } from "../../utils/db";

export default defineEventHandler(async (event) => {
  const item = await getAbout(useDb(event));
  if (!item) throw createError({ statusCode: 404 });
  return item;
});
