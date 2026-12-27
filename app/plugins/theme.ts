import type { ThemeId } from "~/themes/ids";
import { nextTick } from "vue";
import { THEME_PENDING_CLASS } from "~/themes/headScript";
import { preloadTheme } from "~/themes/registry";
import { useThemeStore } from "~/stores/theme";

// Runs on server and client so SSR and hydration both start on the site theme (initName). The
// client then moves to the visitor's stored theme once its
// views are loaded. The pending class is always cleared, so a failed load never hides the page.
export default defineNuxtPlugin((nuxtApp) => {
  const store = useThemeStore();
  store.initName(useRuntimeConfig().public.siteTheme as ThemeId);

  // The static head config also sets data-theme-name; unhead re-applies it after mount and would
  // overwrite the store's direct write, so the attribute follows the active theme through unhead.
  useHead({ htmlAttrs: { "data-theme-name": () => store.active } });

  if (!import.meta.client) return;

  nuxtApp.hook("app:mounted", async () => {
    try {
      if (store.target !== store.siteTheme && (await preloadTheme(store.target))) {
        store.activate(store.target);
        await nextTick();
      }
    } finally {
      document.documentElement.classList.remove(THEME_PENDING_CLASS);
    }
  });
});
