import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrastRatio";

const THEMES = ["live-system", "x-ray", "bug-hunt", "query"] as const;
const TEXT_ON = [
  ["ink", "ground"], ["ink", "surface"], ["muted", "ground"], ["muted", "surface"],
  ["accent", "ground"], ["accent", "surface"], ["on-accent", "accent"], ["ground", "ink"],
] as const;
/** Pairs of a theme's own parts, as token names without the dashes. */
const OWN: Record<(typeof THEMES)[number], [string, string][]> = {
  "live-system": [
    ["ls-panel-ink", "ls-panel"], ["ls-panel-ink", "ls-panel-btn"], ["ls-panel-bad", "ls-panel"], ["ls-on-alarm", "ls-alarm"],
    ["ls-on-head", "ls-head"], ["ls-on-branch-tag", "ls-branch-tag"], ["hw-ink", "ls-picked"], ["hw-muted", "ls-picked"], ["hw-muted", "ls-hovered"],
  ],
  "x-ray": [
    ...["page", "components", "api", "data", "platform", "tint"].map((plate): [string, string] => ["xr-ink", `xr-${plate}`]),
    ["xr-on-card", "xr-card"], ["xr-on-machine", "xr-machine"],
  ],
  "bug-hunt": [],
  query: [
    ...[1, 2, 3, 4, 5, 6, 7].map((n): [string, string] => ["qr-on-kind", `qr-kind-${n}`]),
    ["qr-panel-ink", "qr-panel"], ["qr-word", "qr-panel"], ["qr-on-field", "qr-field"],
  ],
};

const blockOf = (css: string, selector: string): string => {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("}", start));
};

describe.each(THEMES)("%s tokens", (theme) => {
  const css = readFileSync(`app/themes/${theme}/tokens.css`, "utf8");
  const root = `:root[data-theme-name="${theme}"]`;
  const modes = { light: blockOf(css, `${root}[data-theme="light"]`), dark: blockOf(css, `${root}:not([data-theme="light"])`) };
  const colour = (mode: keyof typeof modes, name: string): string => {
    const found = [modes[mode], blockOf(css, root)].map((block) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`).exec(block)?.[1]).find(Boolean);
    if (!found) throw new Error(`no --${name} (${mode})`);
    return found;
  };

  describe.each(["light", "dark"] as const)("%s", (mode) => {
    it.each(TEXT_ON)("%s on %s is at least 4.5:1", (text, ground) => {
      expect(contrastRatio(colour(mode, `hw-${text}`), colour(mode, `hw-${ground}`))).toBeGreaterThanOrEqual(4.5);
    });
    it("its own parts are at least 4.5:1", () => {
      const low = OWN[theme].filter(([text, ground]) => contrastRatio(colour(mode, text), colour(mode, ground)) < 4.5);
      expect(low).toEqual([]);
    });
  });

  it("is scoped to the theme", () => {
    const selectors = css.replace(/\/\*[\s\S]*?\*\//g, "").match(/[^{}]+(?=\{)/g)!.map((s) => s.trim()).filter((s) => !s.startsWith("@"));
    for (const selector of selectors.flatMap((s) => s.split(",\n"))) expect(selector.trim().startsWith(root), selector).toBe(true);
  });
});

describe("the colours that the page takes from a system", () => {
  const css = readFileSync("app/themes/live-system/tokens.css", "utf8");
  const light = blockOf(css, ':root[data-theme-name="live-system"][data-theme="light"]');
  const text = (name: string): string => new RegExp(`--hw-${name}:\\s*(#[0-9a-f]{6})`).exec(light)![1]!;
  const tones = [...css.matchAll(/\[data-tone="(\w+)"\] \{ --hw-ground: (#[0-9a-f]{6}); \}/g)].map(([, name, value]) => [name!, value!] as const);

  it("has one for every tone but the first, which is the theme's own", () => {
    const drawn = [...readFileSync("app/themes/live-system/engine/scenes.ts", "utf8").matchAll(/tone: "(\w+)"/g)].map(([, tone]) => tone!);
    expect(new Set(drawn)).toEqual(new Set(["yellow", ...tones.map(([name]) => name)]));
  });
  it.each(tones)("%s carries the text", (_name, ground) => {
    expect(contrastRatio(text("ink"), ground)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(text("muted"), ground)).toBeGreaterThanOrEqual(4.5);
  });
});
