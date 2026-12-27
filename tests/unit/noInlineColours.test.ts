import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const INLINE_COLOUR = /rgba?\(\s*\d|#[0-9a-fA-F]{3,8}\b/;

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? vueFiles(p) : p.endsWith(".vue") ? [p] : [];
  });
}

describe("inline colours", () => {
  it("keeps colour literals in tokens.css, not in components", () => {
    const offenders = vueFiles("app").filter((f) => INLINE_COLOUR.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
