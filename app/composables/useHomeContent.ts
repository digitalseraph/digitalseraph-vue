import { computed } from "vue";

/** Featured projects for the home page, newest first. Empty while loading. */
export function useFeaturedWork() {
  const { data } = useAsyncData("featured-work", () =>
    queryCollection("work").where("featured", "=", true).order("year", "DESC").all(),
  );
  return computed(() => data.value ?? []);
}

/** Latest published posts for the home page. Empty while loading. */
export function useRecentPosts(limit = 3) {
  const { data } = useAsyncData("writing-teaser", () =>
    queryCollection("writing").where("draft", "=", false).order("date", "DESC").limit(limit).all(),
  );
  return computed(() => data.value ?? []);
}
