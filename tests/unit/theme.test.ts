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
});
