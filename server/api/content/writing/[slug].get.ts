export default defineEventHandler(async (event) => {
  const item = await getPost(useDb(event), readSlug(event));
  if (!item) throw createError({ statusCode: 404 });
  return item;
});
