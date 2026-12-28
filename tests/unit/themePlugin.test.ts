// @vitest-environment nuxt
import { describe, it, expect, beforeEach } from "vitest";
import { registerEndpoint } from "@nuxt/test-utils/runtime";
import themePlugin from "~/plugins/theme";
import { useThemeStore } from "~/stores/theme";
import type { ThemeId } from "~/themes/ids";

let siteTheme: ThemeId = "departures-board";
registerEndpoint("/api/content/site", () => ({ theme: siteTheme, board: null }));

async function runPlugin() {
  const nuxtApp = useNuxtApp();
  await nuxtApp.runWithContext(() => themePlugin(nuxtApp));
  return useThemeStore();
}

describe("theme plugin", () => {
  beforeEach(() => clearNuxtData("site"));

  it("initialises the store with the D1 site theme", async () => {
    siteTheme = "departures-board";
    expect((await runPlugin()).siteTheme).toBe("departures-board");
  });

  // The theme is read at request time, so a publish changes it without a rebuild.
  it("follows a changed D1 site theme", async () => {
    siteTheme = "living-type";
    expect((await runPlugin()).siteTheme).toBe("living-type");
  });
});
