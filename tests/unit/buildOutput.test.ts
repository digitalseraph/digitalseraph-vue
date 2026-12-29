import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Checks the output of `pnpm build`; skipped until a build has run.
const publicDir = resolve(process.cwd(), ".output/public");
const read = (file: string) => readFileSync(resolve(publicDir, file), "utf8");

describe.skipIf(!existsSync(publicDir))(".output/public after pnpm build", () => {
  it("contains _headers", () => {
    expect(existsSync(resolve(publicDir, "_headers"))).toBe(true);
  });

  // The Worker renders every page from D1.
  it("has no prerendered pages", () => {
    for (const file of ["index.html", "work/01-jump/index.html"]) {
      expect(existsSync(resolve(publicDir, file)), file).toBe(false);
    }
  });

  it("ships public/_headers unchanged (Nitro's own rules are dropped)", () => {
    expect(read("_headers")).toBe(readFileSync(resolve(process.cwd(), "public/_headers"), "utf8"));
  });

  it("has one _headers rule per path pattern", () => {
    // A rule's pattern is an unindented, non-comment line.
    const patterns = read("_headers")
      .split("\n")
      .filter((line) => line.trim() && !/^\s/.test(line) && !line.startsWith("#"));
    expect(patterns.length).toBeGreaterThan(0);
    expect(new Set(patterns).size).toBe(patterns.length);
  });
});

// CI builds with WORKERS_CI=1, as Cloudflare does. A generated config would win over wrangler.toml.
it.skipIf(!existsSync(".output/server/index.mjs"))("the build leaves wrangler.toml as the only deploy config", () => {
  expect(existsSync(".wrangler/deploy/config.json")).toBe(false);
});
