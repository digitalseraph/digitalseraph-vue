import { defineStore } from "pinia";
import { THEME_IDS, isThemeId, resolveActiveTheme, type ThemeId } from "~/themes/ids";
import { THEME_NAME_STORAGE_KEY } from "~/themes/headScript";
import { preloadTheme } from "~/themes/registry";
import { restoreScroll } from "~/utils/restoreScroll";

type ThemeMode = "dark" | "light";
/** "overtaken": a newer pick took over, so this one was not applied. */
export type SwitchResult = "switched" | "overtaken" | "failed";
/** What ThemeNotice.vue tells the visitor about the newest pick. */
export type SwitchNotice = { theme: ThemeId; state: "loading" | "failed" };

const STORAGE_KEY = "ds-theme";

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

export const useThemeStore = defineStore("theme", {
  state: () => ({
    mode: "dark" as ThemeMode,
    // Site theme name: the visitor's choice (chosen) over the site default (siteTheme).
    siteTheme: "default" as ThemeId,
    /** What visitors can choose from (site settings). */
    offered: [...THEME_IDS] as ThemeId[],
    chosen: null as ThemeId | null,
    active: "default" as ThemeId,
    notice: null as SwitchNotice | null,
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
    initName(siteTheme: ThemeId, offered: readonly ThemeId[] = THEME_IDS) {
      this.siteTheme = siteTheme;
      this.offered = [...offered];
      this.active = siteTheme;
      const stored = readStoredName();
      const isOffered = isThemeId(stored) && offered.includes(stored);
      this.chosen = isOffered ? stored : null;
      // Else the head script would hide every page until it finds out again that the theme is gone.
      if (stored && !isOffered) removeStoredName();
    },
    // Loads the target theme's views before swapping, so a slow or failed chunk never blanks the page.
    // On failure nothing is persisted and the active theme stays; chosen is realigned with what is active.
    // A quiet switch sets no notice, for a caller that shows the result itself.
    async switchTheme(id: ThemeId | null, { quiet = false } = {}): Promise<SwitchResult> {
      const ticket = ++latestSwitch;
      const target = id ?? this.siteTheme;
      // The site theme rendered the page, so its views are already loaded.
      const isLoaded = target === this.siteTheme || target === this.active;
      this.notice = isLoaded || quiet ? null : { theme: target, state: "loading" };
      const ok = isLoaded || (await preloadTheme(target));
      if (ticket !== latestSwitch) return "overtaken";
      if (!ok) {
        if (this.target !== this.active) this.chosen = this.active === this.siteTheme ? null : this.active;
        if (!quiet) this.noteFailure(target);
        return "failed";
      }
      this.notice = null;
      if (id) writeStoredName(id);
      else removeStoredName();
      this.chosen = id;
      this.activate(target);
      return "switched";
    },
    noteFailure(theme: ThemeId) {
      this.notice = { theme, state: "failed" };
    },
    dismissNotice() {
      this.notice = null;
    },
    // A reload, not a retry: after a deploy the files of the build this page came from are gone.
    reloadInto(id: ThemeId) {
      writeStoredName(id);
      window.location.reload();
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
