import { describe, it, expect } from "vitest";
import { THEME_IDS, THEME_LABELS, isThemeId, resolveActiveTheme } from "~/themes/ids";

describe("isThemeId", () => {
  it("accepts a known id", () => {
    expect(isThemeId("living-type")).toBe(true);
  });

  it("rejects a label-cased string", () => {
    expect(isThemeId("Living type")).toBe(false);
  });

  it("rejects non-strings", () => {
    expect(isThemeId(null)).toBe(false);
  });
});

describe("resolveActiveTheme", () => {
  it("returns the stored id when valid", () => {
    expect(resolveActiveTheme("departures-board", "default")).toBe("departures-board");
  });

  it("falls back to the site theme when nothing is stored", () => {
    expect(resolveActiveTheme(null, "living-type")).toBe("living-type");
  });

  it("falls back to the site theme when the stored id is retired", () => {
    expect(resolveActiveTheme("retired-theme", "default")).toBe("default");
  });
});

describe("THEME_LABELS", () => {
  it("has a label for every id and nothing else", () => {
    expect(Object.keys(THEME_LABELS).sort()).toEqual([...THEME_IDS].sort());
  });
});
