import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent } from "vue";
import {
  __setThemeViewsForTest,
  preloadTheme,
  THEME_VIEWS,
  VIEW_NAMES,
  viewLoader,
  type ViewLoader,
} from "~/themes/registry";

const stub = defineComponent({ render: () => null });
const ok: ViewLoader = () => Promise.resolve({ default: stub });

afterEach(() => {
  __setThemeViewsForTest(null);
  vi.useRealTimers();
});

describe("viewLoader", () => {
  it("falls back to the default loader when the theme has no view", () => {
    __setThemeViewsForTest({ default: { home: ok }, "living-type": {}, "departures-board": {} });
    expect(viewLoader("living-type", "home")).toBe(viewLoader("default", "home"));
  });

  it("prefers the theme's own loader", () => {
    const own: ViewLoader = () => Promise.resolve({ default: stub });
    __setThemeViewsForTest({ default: { home: ok }, "living-type": { home: own }, "departures-board": {} });
    expect(viewLoader("living-type", "home")).toBe(own);
  });

  it("throws a clear error when neither theme nor default has the view", () => {
    __setThemeViewsForTest({ default: {}, "living-type": {}, "departures-board": {} });
    expect(() => viewLoader("living-type", "about")).toThrow(
      'No view "about" registered for theme "living-type" or default',
    );
  });
});

describe("living-type", () => {
  it("defines every view name", () => {
    for (const name of VIEW_NAMES) expect(THEME_VIEWS["living-type"][name], name).toBeTypeOf("function");
  });
});

describe("departures-board", () => {
  it("defines every view name", () => {
    for (const name of VIEW_NAMES) expect(THEME_VIEWS["departures-board"][name], name).toBeTypeOf("function");
  });
});

describe("preloadTheme", () => {
  const views = (loader: ViewLoader) => ({
    default: {},
    "living-type": { home: ok, about: loader },
    "departures-board": {},
  });

  it("resolves true when every loader resolves", async () => {
    __setThemeViewsForTest(views(ok));
    await expect(preloadTheme("living-type")).resolves.toBe(true);
  });

  it("resolves true for a theme with no views", async () => {
    __setThemeViewsForTest(views(ok));
    await expect(preloadTheme("departures-board")).resolves.toBe(true);
  });

  it("resolves false after the timeout when a loader hangs", async () => {
    vi.useFakeTimers();
    __setThemeViewsForTest(views(() => new Promise(() => {})));
    const result = preloadTheme("living-type", 100);
    await vi.advanceTimersByTimeAsync(100);
    await expect(result).resolves.toBe(false);
  });

  // The picker relies on the default limit, so a slow first pick still applies.
  it("allows a slow theme 30 s by default", async () => {
    vi.useFakeTimers();
    __setThemeViewsForTest(views(() => new Promise((r) => setTimeout(() => r({ default: stub }), 29_000))));
    const result = preloadTheme("living-type");
    await vi.advanceTimersByTimeAsync(29_000);
    await expect(result).resolves.toBe(true);
  });

  it("resolves false when a loader rejects", async () => {
    __setThemeViewsForTest(views(() => Promise.reject(new Error("chunk failed"))));
    await expect(preloadTheme("living-type")).resolves.toBe(false);
  });

  it("resolves false, without a pending timer, when a loader throws synchronously", async () => {
    vi.useFakeTimers();
    __setThemeViewsForTest(views(() => { throw new Error("sync"); }));
    await expect(preloadTheme("living-type")).resolves.toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
