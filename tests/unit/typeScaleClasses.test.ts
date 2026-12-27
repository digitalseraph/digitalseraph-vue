import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SIZE_VAR = /text-\[var\(--text-(display-xl|display-l|display-m|body-l|body|mono-l|mono|label)\)\]/;

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? vueFiles(p) : p.endsWith(".vue") ? [p] : [];
  });
}

describe("type scale classes", () => {
  it("never uses text-[var(--text-<size>)], which Tailwind v4 compiles to color", () => {
    const offenders = vueFiles("app").filter((f) => SIZE_VAR.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
