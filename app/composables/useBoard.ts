import { computed } from "vue";
import { useSiteSettings } from "~/composables/useSiteSettings";

/** The departures board lines from the site settings. Awaited so the component suspends until data is ready. */
export async function useBoard() {
  const site = await useSiteSettings();
  return computed(() => site.value.board);
}
