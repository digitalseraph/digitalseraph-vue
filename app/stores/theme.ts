import { defineStore } from "pinia";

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

export const useThemeStore = defineStore("theme", {
  state: () => ({
    mode: "dark" as ThemeMode,
  }),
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
