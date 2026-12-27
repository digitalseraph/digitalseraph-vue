import { computed } from "vue";

/** Featured projects for the home page, newest first. Awaited so the component suspends until data is ready. */
export async function useFeaturedWork() {
  const { data } = await useAsyncData("featured-work", () =>
    queryCollection("work").where("featured", "=", true).order("year", "DESC").all(),
  );
  return computed(() => data.value ?? []);
}

/** Latest published posts for the home page. Awaited so the component suspends until data is ready. */
// The key is fixed, so `limit` must not vary between callers.
export async function useRecentPosts(limit = 3) {
  const { data } = await useAsyncData("writing-teaser", () =>
    queryCollection("writing").where("draft", "=", false).order("date", "DESC").limit(limit).all(),
  );
  return computed(() => data.value ?? []);
}
