import { defineStore } from "pinia";
import { isThemeId, resolveActiveTheme, type ThemeId } from "~/themes/ids";
import { THEME_NAME_STORAGE_KEY } from "~/themes/headScript";

type ThemeMode = "dark" | "light";

const STORAGE_KEY = "ds-theme";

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
    setTheme(id: ThemeId | null) {
      if (id) writeStoredName(id);
      else removeStoredName();
      this.chosen = id;
      this.activate(id ?? this.siteTheme);
    },
    activate(id: ThemeId) {
      this.active = id;
      writeThemeAttribute(id);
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
