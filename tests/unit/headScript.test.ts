import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THEME_IDS } from "../../app/themes/ids";
import {
  HEAD_SCRIPT,
  THEME_FAILSAFE_MS,
  THEME_NAME_STORAGE_KEY,
  THEME_PENDING_CLASS,
} from "../../app/themes/headScript";

const html = document.documentElement;

function run(opts: { store?: Record<string, string>; throws?: boolean; prefersLight?: boolean; site?: string }) {
  html.dataset.siteTheme = opts.site ?? "default";
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => {
      if (opts.throws) throw new Error("denied");
      return opts.store?.[key] ?? null;
    },
  });
  vi.stubGlobal("matchMedia", () => ({ matches: opts.prefersLight ?? false }));
  new Function(HEAD_SCRIPT)();
}

describe("HEAD_SCRIPT", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    html.removeAttribute("data-theme");
    html.classList.remove(THEME_PENDING_CLASS);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("does not hide when the stored theme equals the site theme", () => {
    run({ store: { [THEME_NAME_STORAGE_KEY]: "default" } });
    expect(html.classList.contains(THEME_PENDING_CLASS)).toBe(false);
  });

  it("hides for a different valid stored theme, then un-hides after the failsafe", () => {
    run({ store: { [THEME_NAME_STORAGE_KEY]: "living-type" } });
    expect(html.classList.contains(THEME_PENDING_CLASS)).toBe(true);
    vi.advanceTimersByTime(THEME_FAILSAFE_MS);
    expect(html.classList.contains(THEME_PENDING_CLASS)).toBe(false);
  });

  it("ignores a retired theme id", () => {
    run({ store: { [THEME_NAME_STORAGE_KEY]: "retired-theme" } });
    expect(html.classList.contains(THEME_PENDING_CLASS)).toBe(false);
  });

  it("does not throw or hide when storage throws", () => {
    expect(() => run({ throws: true })).not.toThrow();
    expect(html.classList.contains(THEME_PENDING_CLASS)).toBe(false);
  });

  it("sets light mode from the stored mode", () => {
    run({ store: { "ds-theme": "light" } });
    expect(html.getAttribute("data-theme")).toBe("light");
  });

  it("sets light mode from the OS preference when nothing is stored", () => {
    run({ prefersLight: true });
    expect(html.getAttribute("data-theme")).toBe("light");
  });

  it("keeps dark when dark is stored even if the OS prefers light", () => {
    run({ store: { "ds-theme": "dark" }, prefersLight: true });
    expect(html.getAttribute("data-theme")).toBeNull();
  });

  it("lists every theme id literally so it cannot drift from THEME_IDS", () => {
    for (const id of THEME_IDS) expect(HEAD_SCRIPT).toContain(`"${id}"`);
  });

  it("uses the exported key, class and failsafe", () => {
    expect(HEAD_SCRIPT).toContain(`"${THEME_NAME_STORAGE_KEY}"`);
    expect(HEAD_SCRIPT).toContain(`"${THEME_PENDING_CLASS}"`);
    expect(HEAD_SCRIPT).toContain(String(THEME_FAILSAFE_MS));
  });
});
