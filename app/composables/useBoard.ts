import { computed } from "vue";
import { fetchContent } from "~/utils/fetchContent";
import type { SiteSettings } from "#shared/types/content";

/** The departures board lines from the site settings. Awaited so the component suspends until data is ready. */
export async function useBoard() {
  const { data } = await useAsyncData("site-board", () => fetchContent<SiteSettings>("/api/content/site"));
  return computed(() => data.value?.board ?? null);
}
