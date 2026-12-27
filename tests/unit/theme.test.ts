import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Window } from "happy-dom";
import { setActivePinia, createPinia } from "pinia";
import { useThemeStore } from "~/stores/theme";

describe("theme store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    // Node 25+ ships its own localStorage that shadows happy-dom's, and
    // window === globalThis here, so take storage from a fresh happy-dom window
    vi.stubGlobal("localStorage", new Window().localStorage);
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it("defaults to dark", () => {
    const theme = useThemeStore();
    expect(theme.mode).toBe("dark");
  });

  it("reads stored preference if present", () => {
    localStorage.setItem("ds-theme", "light");
    const theme = useThemeStore();
    theme.init();
    expect(theme.mode).toBe("light");
  });

  it("toggle flips mode and persists", () => {
    const theme = useThemeStore();
    theme.init();
    theme.toggle();
    expect(theme.mode).toBe("light");
    expect(localStorage.getItem("ds-theme")).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("setMode sets mode, persists, and applies", () => {
    const store = useThemeStore();
    store.setMode("light");
    expect(store.mode).toBe("light");
    expect(localStorage.getItem("ds-theme")).toBe("light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    store.setMode("dark");
    expect(store.mode).toBe("dark");
    expect(localStorage.getItem("ds-theme")).toBe("dark");
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("theme store survives storage that throws", () => {
    const blocked = () => { throw new Error("blocked"); };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, clear() {} });
    const theme = useThemeStore();
    expect(() => theme.init()).not.toThrow();
    expect(theme.mode).toBe("dark");
    expect(() => theme.toggle()).not.toThrow();
    expect(theme.mode).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  describe("site theme name", () => {
    const KEY = "ds-theme-name";

    beforeEach(() => document.documentElement.removeAttribute("data-theme-name"));

    it("initName keeps active on the site theme and reads the stored choice into chosen", () => {
      localStorage.setItem(KEY, "living-type");
      const theme = useThemeStore();
      theme.initName("default");
      expect(theme.siteTheme).toBe("default");
      expect(theme.chosen).toBe("living-type");
      expect(theme.active).toBe("default");
      expect(theme.target).toBe("living-type");
    });

    it("initName treats an invalid stored value as no choice", () => {
      localStorage.setItem(KEY, "nope");
      const theme = useThemeStore();
      theme.initName("departures-board");
      expect(theme.chosen).toBeNull();
      expect(theme.active).toBe("departures-board");
      expect(theme.target).toBe("departures-board");
    });

    it("initName with no storage at all (server) puts active on the site theme", () => {
      vi.stubGlobal("localStorage", undefined);
      const theme = useThemeStore();
      theme.initName("living-type");
      expect(theme.active).toBe("living-type");
      expect(theme.chosen).toBeNull();
    });

    it("initName survives storage that throws", () => {
      const blocked = () => { throw new Error("blocked"); };
      vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
      const theme = useThemeStore();
      expect(() => theme.initName("default")).not.toThrow();
      expect(theme.chosen).toBeNull();
    });

    it("setTheme persists, activates and writes data-theme-name", () => {
      const theme = useThemeStore();
      theme.initName("default");
      theme.setTheme("departures-board");
      expect(localStorage.getItem(KEY)).toBe("departures-board");
      expect(theme.chosen).toBe("departures-board");
      expect(theme.active).toBe("departures-board");
      expect(document.documentElement.getAttribute("data-theme-name")).toBe("departures-board");
    });

    it("setTheme(null) removes the key and falls back to the site theme", () => {
      localStorage.setItem(KEY, "living-type");
      const theme = useThemeStore();
      theme.initName("default");
      theme.setTheme("living-type");
      theme.setTheme(null);
      expect(localStorage.getItem(KEY)).toBeNull();
      expect(theme.chosen).toBeNull();
      expect(theme.active).toBe("default");
      expect(document.documentElement.getAttribute("data-theme-name")).toBe("default");
    });

    it("setTheme survives storage that throws", () => {
      const blocked = () => { throw new Error("blocked"); };
      vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
      const theme = useThemeStore();
      expect(() => theme.setTheme("living-type")).not.toThrow();
      expect(theme.active).toBe("living-type");
      expect(() => theme.setTheme(null)).not.toThrow();
    });

    it("activate sets active and data-theme-name without touching storage", () => {
      const theme = useThemeStore();
      theme.initName("default");
      theme.activate("living-type");
      expect(theme.active).toBe("living-type");
      expect(document.documentElement.getAttribute("data-theme-name")).toBe("living-type");
      expect(localStorage.getItem(KEY)).toBeNull();
    });
  });
});
