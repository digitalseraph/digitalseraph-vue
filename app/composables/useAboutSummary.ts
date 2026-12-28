import { computed, type ComputedRef } from "vue";
import { fetchContent } from "~/utils/fetchContent";
import type { AboutItem } from "#shared/types/content";

/** The about summary for the home hero; only that field reaches the payload. Awaited so the component suspends until data is ready. */
export async function useAboutSummary(): Promise<ComputedRef<string>> {
  const { data } = await useAsyncData("about-summary", () => fetchContent<AboutItem>("/api/content/about"), {
    pick: ["summary"],
  });
  return computed(() => data.value?.summary ?? "");
}
