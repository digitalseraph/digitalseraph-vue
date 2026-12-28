import type { ThemeId } from "~/themes/ids";
import { startClientTheme } from "~/themes/startClient";
import { useThemeStore } from "~/stores/theme";

// Runs on server and client so SSR and hydration both start on the site theme (initName). The
// client then moves to the visitor's stored theme once its views are loaded (startClientTheme).
export default defineNuxtPlugin((nuxtApp) => {
  const store = useThemeStore();
  store.initName(useRuntimeConfig().public.siteTheme as ThemeId);

  // The static head config also sets data-theme-name; unhead re-applies it after mount and would
  // overwrite the store's direct write, so the attribute follows the active theme through unhead.
  useHead({ htmlAttrs: { "data-theme-name": () => store.active } });

  if (!import.meta.client) return;

  // Not app:mounted: async views (ThemedView's layout) are still hydrating then, and a light mode
  // set that early renders the mode toggle differently from the SSR output. The first suspense
  // resolve comes after the whole page has hydrated.
  nuxtApp.hooks.hookOnce("app:suspense:resolve", () => startClientTheme(store));
});
