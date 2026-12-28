import { startClientTheme } from "~/themes/startClient";
import { useSiteSettings } from "~/composables/useSiteSettings";
import { useThemeStore } from "~/stores/theme";
import { isAdminPath } from "~/utils/admin/adminPath";

// Runs on server and client so SSR and hydration both start on the site theme (initName), read
// from D1 per request. The client then moves to the visitor's stored theme once its views are
// loaded (startClientTheme).
export default defineNuxtPlugin(async (nuxtApp) => {
  // The admin is outside the theme system; AdminShell sets light or dark itself.
  if (isAdminPath(useRequestURL().pathname)) return;

  const store = useThemeStore();
  const site = await useSiteSettings();
  store.initName(site.value.theme);

  // Both attributes are on the SSR <html>, so HEAD_SCRIPT can compare the stored theme with the
  // site theme before paint. data-theme-name follows the active theme through unhead: unhead
  // re-applies head attributes after mount and would overwrite a direct write.
  useHead({ htmlAttrs: { "data-site-theme": site.value.theme, "data-theme-name": () => store.active } });

  if (!import.meta.client) return;

  // Not app:mounted: async views (ThemedView's layout) are still hydrating then, and a light mode
  // set that early renders the mode toggle differently from the SSR output. The first suspense
  // resolve comes after the whole page has hydrated.
  nuxtApp.hooks.hookOnce("app:suspense:resolve", () => startClientTheme(store));
});
