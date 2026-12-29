import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrastRatio";

const tokens = readFileSync("app/assets/css/tokens.css", "utf8");
const admin = readFileSync("app/assets/css/admin.css", "utf8");

/** Declaration block of the first rule whose selector is exactly `selector`. */
function block(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`missing rule: ${selector}`);
  return css.slice(start, css.indexOf("}", start));
}

function hex(body: string, prop: string): string {
  const value = new RegExp(`${prop}:\\s*(#[0-9a-fA-F]{6})\\b`).exec(body)?.[1];
  if (!value) throw new Error(`missing ${prop}`);
  return value;
}

const theme = block(tokens, "@theme");
const dark = block(tokens, ":root");
const light = block(tokens, ':root[data-theme="light"]');
const GROUNDS = {
  dark: [hex(theme, "--color-canvas"), hex(theme, "--color-canvas-raised")],
  light: [hex(light, "--canvas"), hex(light, "--canvas-raised")],
};

describe.each([
  ["dark", dark, GROUNDS.dark],
  ["light", light, GROUNDS.light],
] as const)("status colours, %s", (_mode, body, [canvas, raised]) => {
  it.each(["--danger", "--warning"])("%s is at least 4.5:1 on both grounds", (token) => {
    expect(contrastRatio(hex(body, token), canvas!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(hex(body, token), raised!)).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each([
  ["admin.css", admin],
  ["admin-form.css", readFileSync("app/assets/css/admin-form.css", "utf8")],
  ["admin-editor.css", readFileSync("app/assets/css/admin-editor.css", "utf8")],
  ["admin-preview.css", readFileSync("app/assets/css/admin-preview.css", "utf8")],
  ["admin-item.css", readFileSync("app/assets/css/admin-item.css", "utf8")],
  ["admin-lists.css", readFileSync("app/assets/css/admin-lists.css", "utf8")],
])("%s", (_file, css) => {
  it("takes every colour from the site tokens", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(/);
  });
});
