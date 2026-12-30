import { fetchOrNull } from "~/utils/fetchContent";
import type { AboutItem } from "#shared/types/content";

/** The photo of the About page; only that field reaches the payload. */
export function usePortrait() {
  const { data } = useAsyncData("portrait", async () => (await fetchOrNull<AboutItem>("/api/content/about"))?.portrait ?? null);
  return data;
}
