import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrastRatio";

const PAIRS = [
  ["hw-ink", "hw-ground"], ["hw-ink", "hw-surface"], ["hw-ink", "pf-soft"], ["hw-ink", "pf-fill"], ["hw-ink", "pf-card"],
  ["hw-muted", "hw-ground"], ["hw-muted", "hw-surface"],
  ["hw-accent", "hw-ground"], ["hw-accent", "hw-surface"], ["hw-accent", "pf-soft"], ["hw-on-accent", "hw-accent"],
  ["pf-on-deep", "pf-deep"],
] as const;

const blockOf = (css: string, selector: string): string => {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("}", start));
};

describe.each(["portrait", "profile", "one-screen", "reading"])("%s tokens", (theme) => {
  const css = readFileSync(`app/themes/${theme}/tokens.css`, "utf8");
  const root = `:root[data-theme-name="${theme}"]`;
  const modes = { light: blockOf(css, `${root}[data-theme="light"]`), dark: blockOf(css, `${root}:not([data-theme="light"])`) };
  const colour = (mode: keyof typeof modes, name: string): string => new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(modes[mode])![1]!;

  it.each(["light", "dark"] as const)("%s: text is at least 4.5:1, and the edge of a button 3:1", (mode) => {
    const low = PAIRS.map(([a, b]) => [`${a} on ${b}`, contrastRatio(colour(mode, a), colour(mode, b))] as const).filter(([, ratio]) => ratio < 4.5);
    expect(low).toEqual([]);
    expect(contrastRatio(colour(mode, "hw-line"), colour(mode, "hw-ground"))).toBeGreaterThanOrEqual(3);
  });

  it("is scoped to the theme", () => {
    const selectors = css.replace(/\/\*[\s\S]*?\*\//g, "").match(/[^{}]+(?=\{)/g)!.map((s) => s.trim()).filter((s) => !s.startsWith("@"));
    for (const selector of selectors) expect(selector.startsWith(root), selector).toBe(true);
  });
});
