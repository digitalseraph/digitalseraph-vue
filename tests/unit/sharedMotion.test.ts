import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync("app/themes/shared/motion.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** Body of the first at-rule whose prelude contains `prelude`, brace-matched. */
function atRule(source: string, prelude: string): string | null {
  const at = source.indexOf(prelude);
  if (at < 0) return null;
  const open = source.indexOf("{", at);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === "{") depth++;
    if (source[i] === "}" && --depth === 0) return source.slice(open + 1, i);
  }
  return null;
}

describe("shared motion layer", () => {
  it("never transitions all", () => {
    expect(css).not.toMatch(/transition(-property)?:\s*[^;]*\ball\b/);
  });

  it("has a reduced-motion block", () => {
    expect(css).toContain("prefers-reduced-motion: reduce");
  });

  it("keeps every :hover rule inside the fine-pointer media query", () => {
    const hoverMq = atRule(css, "(hover: hover) and (pointer: fine)");
    expect(hoverMq).not.toBeNull();
    expect(css).toContain(":hover");
    const outside = css.replace(hoverMq!, "");
    expect(outside).not.toContain(":hover");
  });

  it("never transitions :focus-visible", () => {
    const rules = css.split("}").filter((r) => r.includes(":focus-visible"));
    for (const r of rules) expect(r).not.toMatch(/transition|animation/);
  });

  it("animates entrances only under [data-enter]", () => {
    for (const cls of [".m-line > span", ".m-up", ".m-rule"]) {
      const animated = css.split("}").filter((r) => r.includes(cls) && r.includes("animation"));
      for (const r of animated) expect(r).toContain("[data-enter]");
    }
  });
});
