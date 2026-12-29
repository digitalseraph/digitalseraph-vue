import { computed, type ComputedRef } from "vue";
import { usePageData } from "~/composables/usePageData";
import { fetchOrNull } from "~/utils/fetchContent";
import type { AboutItem } from "#shared/types/content";

/**
 * The about summary for the home hero; only that field reaches the payload. A missing about row is an
 * empty summary, not an error. Awaited so the component suspends until data is ready.
 */
export async function useAboutSummary(): Promise<ComputedRef<string>> {
  const { data } = await usePageData("about-summary", async () => ({
    summary: (await fetchOrNull<AboutItem>("/api/content/about"))?.summary ?? "",
  }));
  return computed(() => data.value?.summary ?? "");
}
