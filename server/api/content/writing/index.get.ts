const MAX_LIMIT = 50;

export default defineEventHandler((event) => {
  const { limit } = getQuery(event);
  if (limit === undefined) return listPosts(useDb(event));
  const n = Number(limit);
  if (typeof limit !== "string" || !Number.isInteger(n) || n < 1 || n > MAX_LIMIT) {
    throw createError({ statusCode: 400, statusMessage: `limit must be an integer from 1 to ${MAX_LIMIT}` });
  }
  return listPosts(useDb(event), { limit: n });
});
