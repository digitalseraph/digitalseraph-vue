import { defineStore } from "pinia";
import { isThemeId, resolveActiveTheme, type ThemeId } from "~/themes/ids";
import { THEME_NAME_STORAGE_KEY } from "~/themes/headScript";
import { preloadTheme } from "~/themes/registry";

type ThemeMode = "dark" | "light";

const STORAGE_KEY = "ds-theme";

export interface SwitchOptions {
  /** Preload budget in ms; defaults to the registry's. */
  timeoutMs?: number;
  /** Checked after the preload; false abandons the switch (the head failsafe already showed the site theme). */
  shouldApply?: () => boolean;
}

// Only the newest switchTheme call may apply, so overlapping picks can't land out of order.
let latestSwitch = 0;

// Storage can throw (Safari private mode, blocked cookies); the theme still works without it.
function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStored(mode: ThemeMode) {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // not persisted
  }
}

function readStoredName(): string | null {
  if (import.meta.server) return null;
  try {
    return localStorage.getItem(THEME_NAME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredName(id: ThemeId) {
  try {
    localStorage.setItem(THEME_NAME_STORAGE_KEY, id);
  } catch {
    // not persisted
  }
}

function removeStoredName() {
  try {
    localStorage.removeItem(THEME_NAME_STORAGE_KEY);
  } catch {
    // not persisted
  }
}

function writeThemeAttribute(id: ThemeId) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme-name", id);
}

// A theme with its own layout remounts the page shell; the document is briefly short and the browser
// clamps scrollY to 0. Put the visitor back where they were once the new layout has rendered.
const SCROLL_RESTORE_FRAMES = 30;
function restoreScroll(y: number) {
  if (y <= 0 || typeof requestAnimationFrame === "undefined") return;
  let frames = 0;
  const step = () => {
    window.scrollTo(0, y);
    if (Math.abs(window.scrollY - y) > 1 && ++frames < SCROLL_RESTORE_FRAMES) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export const useThemeStore = defineStore("theme", {
  state: () => ({
    mode: "dark" as ThemeMode,
    // Site theme name: the visitor's choice (chosen) over the site default (siteTheme).
    siteTheme: "default" as ThemeId,
    chosen: null as ThemeId | null,
    active: "default" as ThemeId,
  }),
  getters: {
    target: (state): ThemeId => resolveActiveTheme(state.chosen, state.siteTheme),
  },
  actions: {
    init() {
      if (typeof window === "undefined") return;
      const stored = readStored();
      if (stored === "dark" || stored === "light") {
        this.mode = stored;
      } else if (window.matchMedia?.("(prefers-color-scheme: light)").matches) {
        this.mode = "light";
      } else {
        this.mode = "dark";
      }
      this.apply();
    },
    toggle() {
      this.mode = this.mode === "dark" ? "light" : "dark";
      writeStored(this.mode);
      this.apply();
    },
    setMode(mode: ThemeMode) {
      this.mode = mode;
      writeStored(this.mode);
      this.apply();
    },
    // Leaves active on the site theme so hydration matches the SSR output; the plugin activates target later.
    initName(siteTheme: ThemeId) {
      this.siteTheme = siteTheme;
      this.active = siteTheme;
      const stored = readStoredName();
      this.chosen = isThemeId(stored) ? stored : null;
    },
    // Loads the target theme's views before swapping, so a slow or failed chunk never blanks the page.
    // On failure nothing is persisted and the active theme stays; chosen is realigned with what is active.
    async switchTheme(id: ThemeId | null, { timeoutMs, shouldApply }: SwitchOptions = {}): Promise<boolean> {
      const ticket = ++latestSwitch;
      const target = id ?? this.siteTheme;
      // The site theme rendered the page, so its views are already loaded.
      const ok = target === this.siteTheme || target === this.active || (await preloadTheme(target, timeoutMs));
      if (ticket !== latestSwitch) return false;
      if (!ok || shouldApply?.() === false) {
        if (this.target !== this.active) this.chosen = this.active === this.siteTheme ? null : this.active;
        return false;
      }
      if (id) writeStoredName(id);
      else removeStoredName();
      this.chosen = id;
      this.activate(target);
      return true;
    },
    activate(id: ThemeId) {
      const y = typeof window === "undefined" ? 0 : window.scrollY;
      this.active = id;
      writeThemeAttribute(id);
      restoreScroll(y);
    },
    apply() {
      if (typeof document === "undefined") return;
      if (this.mode === "light") {
        document.documentElement.setAttribute("data-theme", "light");
      } else {
        document.documentElement.removeAttribute("data-theme");
      }
    },
  },
});
