import { computed, type ComputedRef } from "vue";
import { usePageData } from "~/composables/usePageData";
import { fetchOrNull } from "~/utils/fetchContent";
import type { AboutItem } from "#shared/types/content";

const load = async () => {
  const about = await fetchOrNull<AboutItem>("/api/content/about");
  return { summary: about?.summary ?? "", portrait: about?.portrait ?? null };
};
// One key: the summary and the photo come with one request, and a theme switch asks for neither.
const useAboutIntro = () => usePageData("about-summary", load);

/**
 * The about summary for the home hero; the body stays out of the payload. A missing about row is an
 * empty summary, not an error. Awaited so the component suspends until data is ready.
 */
export async function useAboutSummary(): Promise<ComputedRef<string>> {
  const { data } = await useAboutIntro();
  return computed(() => data.value?.summary ?? "");
}

/** The photo of the About page, for a home page or a layout. Null when there is none. */
export function useAboutPortrait() {
  const { data, status } = useAboutIntro();
  return {
    portrait: computed(() => data.value?.portrait ?? null),
    isLoading: computed(() => status.value === "idle" || status.value === "pending"),
  };
}
