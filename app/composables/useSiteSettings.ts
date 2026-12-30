import { computed, type ComputedRef } from "vue";
import { fetchOrNull } from "~/utils/fetchContent";
import { THEME_IDS } from "#shared/themeIds";
import type { SiteSettings } from "#shared/types/content";

const DEFAULT_SITE: SiteSettings = { theme: "default", themes: [...THEME_IDS], board: null };

/**
 * The site settings (default theme, themes on offer, board lines) from D1, read per request. A missing row or a failed
 * read falls back to the default theme with no board; only a real failure stays in the payload as an error.
 */
export async function useSiteSettings(): Promise<ComputedRef<SiteSettings>> {
  const { data } = await useAsyncData("site", () => fetchOrNull<SiteSettings>("/api/content/site"));
  return computed(() => data.value ?? DEFAULT_SITE);
}
