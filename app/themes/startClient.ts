import { nextTick } from "vue";
import { THEME_PENDING_CLASS } from "./headScript";
import type { useThemeStore } from "~/stores/theme";

/**
 * Client start-up for the theme store, run once the page has hydrated (first
 * app:suspense:resolve): light/dark mode, then the visitor's stored theme. The head
 * script's failsafe shows the site theme if the stored one is not ready in time; the
 * stored theme still switches in when it has loaded, unless the visitor picked another
 * one meanwhile. The pending class is always cleared.
 */
export async function startClientTheme(store: ReturnType<typeof useThemeStore>) {
  store.init();
  try {
    if (store.target !== store.siteTheme && (await store.switchTheme(store.chosen)) === "switched") await nextTick();
  } finally {
    document.documentElement.classList.remove(THEME_PENDING_CLASS);
  }
}
