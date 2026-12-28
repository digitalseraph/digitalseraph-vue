export default defineEventHandler(async (event) => {
  const item = await getWork(useDb(event), readSlug(event));
  if (!item) throw createError({ statusCode: 404 });
  return item;
});
