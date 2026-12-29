import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent } from "vue";
import { Window } from "happy-dom";
import { createPinia, setActivePinia } from "pinia";
import { useThemeStore } from "~/stores/theme";
import { __setThemeViewsForTest, type ViewLoader } from "~/themes/registry";
import { THEME_FAILSAFE_MS } from "~/themes/headScript";
import { startClientTheme } from "~/themes/startClient";

const KEY = "ds-theme-name";
const stub = defineComponent({ render: () => null });
const ok: ViewLoader = () => Promise.resolve({ default: stub });
const fail: ViewLoader = () => Promise.reject(new Error("chunk failed"));
const views = (loader: ViewLoader) => ({
  default: { home: ok },
  "living-type": { home: loader },
  "departures-board": {},
});

const html = () => document.documentElement;

beforeEach(() => {
  setActivePinia(createPinia());
  vi.stubGlobal("localStorage", new Window().localStorage);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  html().removeAttribute("data-theme");
  html().removeAttribute("data-theme-name");
  html().classList.add("theme-pending");
});

afterEach(() => {
  __setThemeViewsForTest(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  html().classList.remove("theme-pending");
});

describe("switchTheme", () => {
  it("preloads, persists and activates on success", async () => {
    __setThemeViewsForTest(views(ok));
    const store = useThemeStore();
    store.initName("default");
    expect(await store.switchTheme("living-type")).toBe(true);
    expect(store.active).toBe("living-type");
    expect(store.chosen).toBe("living-type");
    expect(localStorage.getItem(KEY)).toBe("living-type");
    expect(html().getAttribute("data-theme-name")).toBe("living-type");
  });

  it("keeps the active theme and stores nothing when the preload fails", async () => {
    __setThemeViewsForTest(views(fail));
    const store = useThemeStore();
    store.initName("default");
    expect(await store.switchTheme("living-type")).toBe(false);
    expect(store.active).toBe("default");
    expect(store.chosen).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("resolves null to the site theme, skips the preload and clears storage", async () => {
    const siteLoader = vi.fn(ok);
    __setThemeViewsForTest({ ...views(ok), default: { home: siteLoader } });
    localStorage.setItem(KEY, "living-type");
    const store = useThemeStore();
    store.initName("default");
    store.activate("living-type");
    expect(await store.switchTheme(null)).toBe(true);
    expect(siteLoader).not.toHaveBeenCalled();
    expect(store.active).toBe("default");
    expect(store.chosen).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("survives storage that throws", async () => {
    __setThemeViewsForTest(views(ok));
    const blocked = () => { throw new Error("blocked"); };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
    const store = useThemeStore();
    store.initName("default");
    expect(await store.switchTheme("living-type")).toBe(true);
    expect(store.active).toBe("living-type");
  });

  it("lets only the latest of overlapping switches apply", async () => {
    let release!: () => void;
    const slow: ViewLoader = () => new Promise((r) => { release = () => r({ default: stub }); });
    __setThemeViewsForTest({ ...views(slow), "departures-board": { home: ok } });
    const store = useThemeStore();
    store.initName("default");
    const first = store.switchTheme("living-type");
    expect(await store.switchTheme("departures-board")).toBe(true);
    release();
    expect(await first).toBe(false);
    expect(store.active).toBe("departures-board");
  });

  it("after a failed stored-on-load switch, chosen shows the active theme and storage is kept", async () => {
    __setThemeViewsForTest(views(fail));
    localStorage.setItem(KEY, "living-type");
    const store = useThemeStore();
    store.initName("default");
    expect(store.chosen).toBe("living-type");
    await store.switchTheme(store.chosen);
    expect(store.chosen).toBeNull();
    expect(localStorage.getItem(KEY)).toBe("living-type");
  });
});

describe("startClientTheme", () => {
  beforeEach(() => vi.spyOn(performance, "now").mockReturnValue(100));

  async function start(stored: string | null = "living-type") {
    if (stored) localStorage.setItem(KEY, stored);
    const store = useThemeStore();
    store.initName("default");
    await startClientTheme(store);
    return store;
  }

  it("initialises light/dark mode", async () => {
    __setThemeViewsForTest(views(ok));
    localStorage.setItem("ds-theme", "light");
    const store = await start(null);
    expect(store.mode).toBe("light");
    expect(html().getAttribute("data-theme")).toBe("light");
  });

  it("activates a stored theme whose views load", async () => {
    __setThemeViewsForTest(views(ok));
    const store = await start();
    expect(store.active).toBe("living-type");
    expect(html().classList.contains("theme-pending")).toBe(false);
  });

  it("keeps the site theme when the loader fails", async () => {
    __setThemeViewsForTest(views(fail));
    const store = await start();
    expect(store.active).toBe("default");
    expect(store.chosen).toBeNull();
    expect(localStorage.getItem(KEY)).toBe("living-type");
    expect(html().classList.contains("theme-pending")).toBe(false);
  });

  it("activates a stored theme that loads after the head failsafe has shown the page", async () => {
    vi.useFakeTimers();
    __setThemeViewsForTest(views(() => new Promise((r) => setTimeout(() => r({ default: stub }), 10_000))));
    const started = start();
    html().classList.remove("theme-pending"); // the head script's failsafe
    await vi.advanceTimersByTimeAsync(10_000);
    const store = await started;
    expect(store.active).toBe("living-type");
  });

  it("activates a stored theme when the page itself arrived after the failsafe time", async () => {
    vi.spyOn(performance, "now").mockReturnValue(THEME_FAILSAFE_MS + 100);
    __setThemeViewsForTest(views(() => new Promise((r) => setTimeout(() => r({ default: stub }), 20))));
    const store = await start();
    expect(store.active).toBe("living-type");
    expect(html().classList.contains("theme-pending")).toBe(false);
  });

  it("gives up on a hung load after 30 s, keeping the site theme and the stored choice", async () => {
    vi.useFakeTimers();
    __setThemeViewsForTest(views(() => new Promise(() => {})));
    localStorage.setItem(KEY, "living-type");
    const store = useThemeStore();
    store.initName("default");
    let ended = false;
    void startClientTheme(store).then(() => { ended = true; });
    await vi.advanceTimersByTimeAsync(29_999);
    expect(ended).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(ended).toBe(true);
    expect(store.active).toBe("default");
    expect(store.chosen).toBeNull();
    expect(localStorage.getItem(KEY)).toBe("living-type");
    expect(html().classList.contains("theme-pending")).toBe(false);
  });

  it.each([
    ["another theme", "departures-board", "departures-board"],
    ["the site default", null, "default"],
  ] as const)("lets a pick of %s during a slow start-up load win", async (_, pick, active) => {
    let release!: () => void;
    const slow: ViewLoader = () => new Promise((r) => { release = () => r({ default: stub }); });
    __setThemeViewsForTest({ ...views(slow), "departures-board": { home: ok } });
    localStorage.setItem(KEY, "living-type");
    const store = useThemeStore();
    store.initName("default");
    const started = startClientTheme(store);
    await Promise.resolve(); // the loaders start in a microtask
    expect(await store.switchTheme(pick)).toBe(true);
    release();
    await started;
    expect(store.active).toBe(active);
    expect(store.chosen).toBe(pick);
    expect(localStorage.getItem(KEY)).toBe(pick);
    expect(html().classList.contains("theme-pending")).toBe(false);
  });

  it("skips the preload when the target is the site theme", async () => {
    const siteLoader = vi.fn(ok);
    __setThemeViewsForTest({ ...views(ok), default: { home: siteLoader } });
    const store = await start("default");
    expect(siteLoader).not.toHaveBeenCalled();
    expect(store.active).toBe("default");
    expect(html().classList.contains("theme-pending")).toBe(false);
  });
});
