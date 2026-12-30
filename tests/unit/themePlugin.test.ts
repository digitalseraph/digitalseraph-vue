// @vitest-environment nuxt
import { Window } from "happy-dom";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockNuxtImport, registerEndpoint } from "@nuxt/test-utils/runtime";
import themePlugin from "~/plugins/theme";
import { useThemeStore } from "~/stores/theme";
import { THEME_NAME_STORAGE_KEY } from "~/themes/headScript";
import { THEME_IDS, type ThemeId } from "~/themes/ids";

const { requestUrl } = vi.hoisted(() => ({ requestUrl: vi.fn() }));
mockNuxtImport("useRequestURL", () => requestUrl);

let siteTheme: ThemeId = "departures-board";
let offered: ThemeId[] = [...THEME_IDS];
let siteReads = 0;
registerEndpoint("/api/content/site", () => {
  siteReads += 1;
  return { theme: siteTheme, themes: offered, board: null };
});

async function runPlugin() {
  const nuxtApp = useNuxtApp();
  await nuxtApp.runWithContext(() => themePlugin(nuxtApp));
  return useThemeStore();
}

describe("theme plugin", () => {
  beforeEach(() => {
    clearNuxtData("site");
    siteReads = 0;
    requestUrl.mockReturnValue(new URL("https://digitalseraph.com/"));
  });

  it("initialises the store with the D1 site theme", async () => {
    siteTheme = "departures-board";
    expect((await runPlugin()).siteTheme).toBe("departures-board");
  });

  // The theme is read at request time, so a publish changes it without a rebuild.
  it("follows a changed D1 site theme", async () => {
    siteTheme = "living-type";
    expect((await runPlugin()).siteTheme).toBe("living-type");
  });

  it("keeps a stored theme only while it is on offer", async () => {
    vi.stubGlobal("localStorage", new Window().localStorage);
    siteTheme = "default";
    localStorage.setItem(THEME_NAME_STORAGE_KEY, "query");
    expect((await runPlugin()).chosen).toBe("query");

    offered = ["default", "portrait"];
    clearNuxtData("site");
    const store = await runPlugin();
    expect([store.chosen, store.target, store.offered]).toEqual([null, "default", ["default", "portrait"]]);
    expect(localStorage.getItem(THEME_NAME_STORAGE_KEY)).toBeNull();
    offered = [...THEME_IDS];
    vi.unstubAllGlobals();
  });

  // The admin is outside the theme system: no site read, no theme start-up.
  it("does nothing on an admin path", async () => {
    siteTheme = "living-type";
    useThemeStore().initName("default");
    requestUrl.mockReturnValue(new URL("https://digitalseraph.com/admin/work/x"));
    expect((await runPlugin()).siteTheme).toBe("default");
    expect(siteReads).toBe(0);
  });
});
