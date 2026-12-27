import type { ThemeId } from "~/themes/ids";
import { nextTick } from "vue";
import { THEME_PENDING_CLASS } from "~/themes/headScript";
import { preloadTheme } from "~/themes/registry";
import { useThemeStore } from "~/stores/theme";

// Hydrates on the site theme (initName), then moves to the visitor's stored theme once its
// views are loaded. The pending class is always cleared, so a failed load never hides the page.
export default defineNuxtPlugin((nuxtApp) => {
  const store = useThemeStore();
  store.initName(useRuntimeConfig().public.siteTheme as ThemeId);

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
