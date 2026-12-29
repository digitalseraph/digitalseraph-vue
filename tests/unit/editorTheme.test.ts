import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { adminHighlightStyle } from "~/utils/admin/editorTheme";
import { contrastRatio } from "./contrastRatio";

const source = readFileSync("app/utils/admin/editorTheme.ts", "utf8");
const tokens = readFileSync("app/assets/css/tokens.css", "utf8");
const admin = readFileSync("app/assets/css/admin.css", "utf8");

/** The value a custom property has in the first rule for `selector`, or null. */
function declared(css: string, selector: string, name: string): string | null {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("\n}", start));
  return new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1] ?? null;
}

/** Follows a token from the editor to its hex value: --admin-text, --text, --color-text, #fafafa. */
function hex(name: string, mode: "dark" | "light"): string {
  const value =
    declared(admin, ":root[data-admin]", name) ??
    (mode === "light" ? declared(tokens, ':root[data-theme="light"]', name) : null) ??
    declared(tokens, "\n:root", name) ??
    declared(tokens, "@theme", name);
  if (value?.startsWith("#")) return value;
  const next = /^var\((--[\w-]+)\)$/.exec(value ?? "")?.[1];
  if (!next) throw new Error(`${name} is no plain colour: ${value}`);
  return hex(next, mode);
}

const tokenIn = (value: string) => /^var\((--admin-[\w-]+)\)$/.exec(value)![1]!;
const highlights = [...new Set(adminHighlightStyle.specs.flatMap((spec) => (spec.color ? [tokenIn(String(spec.color))] : [])))];
/** Every rule of the theme that sets both a text and a ground colour. */
const pairs = [...source.matchAll(/\{[^{}]*\}/g)].flatMap(([rule]) => {
  const ground = /backgroundColor: "([^"]+)"/.exec(rule)?.[1];
  const text = /\bcolor: "([^"]+)"/.exec(rule)?.[1];
  if (!ground || !text) return [];
  return [[tokenIn(text), ground === "transparent" ? "--admin-panel" : tokenIn(ground)] as const];
});

describe.each(["dark", "light"] as const)("editor colours, %s", (mode) => {
  it.each(highlights)("%s is at least 4.5:1 on the editor's ground", (name) => {
    expect(contrastRatio(hex(name, mode), hex("--admin-panel", mode))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(pairs)("%s is at least 4.5:1 on %s", (text, ground) => {
    expect(contrastRatio(hex(text, mode), hex(ground, mode))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the editor theme", () => {
  it("covers the text, its selection and the search matches", () => {
    expect(highlights.length).toBeGreaterThan(1);
    expect(pairs.length).toBeGreaterThanOrEqual(3);
  });

  it("takes every colour from the site tokens", () => {
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(|\b(white|black|red|gr[ae]y)\b/);
  });
});
