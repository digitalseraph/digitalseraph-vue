import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { readSiteTheme } from "~/themes/siteSettings";

describe("readSiteTheme", () => {
  it("returns the configured theme", () => {
    expect(readSiteTheme("theme: living-type\n")).toBe("living-type");
  });

  it("falls back to default when theme is absent", () => {
    expect(readSiteTheme("board:\n  name: x\n")).toBe("default");
  });

  it("throws on an unknown theme, naming the value", () => {
    expect(() => readSiteTheme("theme: neon\n")).toThrow(
      'content/site.yml: theme "neon" is not one of default, living-type, departures-board',
    );
  });

  it("parses the real content/site.yml", () => {
    const text = readFileSync("content/site.yml", "utf8");
    expect(() => readSiteTheme(text)).not.toThrow();
  });
});
