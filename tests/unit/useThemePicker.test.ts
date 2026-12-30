import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Window } from "happy-dom";
import { setActivePinia, createPinia } from "pinia";
import { useThemeStore } from "~/stores/theme";
import { useThemePicker } from "~/composables/useThemePicker";

describe("useThemePicker", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.stubGlobal("localStorage", new Window().localStorage);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("lists the themes then the site default, with labels", () => {
    const { options } = useThemePicker();
    expect(options.value.map((o) => [o.id, o.label])).toEqual([
      ["default", "Default"],
      ["living-type", "Living type"],
      ["departures-board", "Departures board"],
      ["live-system", "Live system"],
      ["x-ray", "X-ray"],
      ["bug-hunt", "Bug hunt"],
      ["query", "Query"],
      ["portrait", "Portrait"],
      ["profile", "Profile"],
      ["one-screen", "One screen"],
      ["reading", "Reading"],
      [null, "Use site default"],
    ]);
  });

  it("lists only what the site offers, and has no choice with one theme", () => {
    const store = useThemeStore();
    store.initName("default", ["default", "portrait"]);
    const { options, hasChoice } = useThemePicker();
    expect(options.value.map((o) => o.id)).toEqual(["default", "portrait", null]);
    expect(hasChoice.value).toBe(true);
    store.initName("default", ["default"]);
    expect(hasChoice.value).toBe(false);
  });

  it("marks only the chosen option as selected", async () => {
    const store = useThemeStore();
    const { options } = useThemePicker();
    expect(options.value.filter((o) => o.selected).map((o) => o.id)).toEqual([null]);
    await store.switchTheme("living-type");
    expect(options.value.filter((o) => o.selected).map((o) => o.id)).toEqual(["living-type"]);
  });

  it("choose sets the theme and choose(null) clears it", async () => {
    const store = useThemeStore();
    const { choose } = useThemePicker();
    await choose("departures-board");
    expect(store.chosen).toBe("departures-board");
    await choose(null);
    expect(store.chosen).toBeNull();
  });
});
