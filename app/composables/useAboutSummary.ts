import { computed, type ComputedRef } from "vue";
import { fetchOrNull } from "~/utils/fetchContent";
import type { AboutItem } from "#shared/types/content";

/**
 * The about summary for the home hero; only that field reaches the payload. A missing about row is an
 * empty summary, not an error. Awaited so the component suspends until data is ready.
 */
export async function useAboutSummary(): Promise<ComputedRef<string>> {
  // transform, not pick: pick cannot read a null (missing) row.
  const { data } = await useAsyncData("about-summary", () => fetchOrNull<AboutItem>("/api/content/about"), {
    transform: (about) => ({ summary: about?.summary ?? "" }),
  });
  return computed(() => data.value?.summary ?? "");
}
