import { computed } from "vue";

/** The departures board lines from site.yml. Awaited so the component suspends until data is ready. */
export async function useBoard() {
  const { data } = await useAsyncData("site-board", () => queryCollection("site").first());
  return computed(() => data.value?.board ?? null);
}
