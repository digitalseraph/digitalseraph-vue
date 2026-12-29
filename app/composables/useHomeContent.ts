import { computed } from "vue";
import { usePageData } from "~/composables/usePageData";
import { fetchContent } from "~/utils/fetchContent";
import type { PostItem, WorkItem } from "#shared/types/content";

/** Featured projects for the home page, newest first. Awaited so the component suspends until data is ready. */
export async function useFeaturedWork() {
  // The API lists work newest first; filtering keeps that order.
  const { data } = await usePageData("featured-work", async () =>
    (await fetchContent<WorkItem[]>("/api/content/work")).filter((w) => w.featured),
  );
  return computed(() => data.value ?? []);
}

/** Latest published posts for the home page. Awaited so the component suspends until data is ready. */
// The key is fixed, so `limit` must not vary between callers.
export async function useRecentPosts(limit = 3) {
  const { data } = await usePageData("writing-teaser", () =>
    fetchContent<PostItem[]>("/api/content/writing", { limit }),
  );
  return computed(() => data.value ?? []);
}
