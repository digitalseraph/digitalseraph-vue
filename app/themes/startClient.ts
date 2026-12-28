import { nextTick } from "vue";
import { THEME_FAILSAFE_MS, THEME_PENDING_CLASS } from "./headScript";
import type { useThemeStore } from "~/stores/theme";

/**
 * Client start-up for the theme store, run once the page has hydrated (first
 * app:suspense:resolve): light/dark mode, then the visitor's stored theme. The head
 * failsafe timer started at head parse, so the preload gets only the time it has left,
 * and a switch that finishes after the failsafe fired is dropped rather than flashing
 * in over the site theme. The pending class is always cleared.
 */
export async function startClientTheme(store: ReturnType<typeof useThemeStore>) {
  const root = document.documentElement;
  store.init();
  try {
    if (store.target !== store.siteTheme) {
      const switched = await store.switchTheme(store.chosen, {
        timeoutMs: Math.max(0, THEME_FAILSAFE_MS - performance.now()),
        shouldApply: () => root.classList.contains(THEME_PENDING_CLASS),
      });
      if (switched) await nextTick();
    }
  } finally {
    root.classList.remove(THEME_PENDING_CLASS);
  }
}
