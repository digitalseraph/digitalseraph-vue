import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Checks the output of `pnpm build`; skipped until a build has run.
const publicDir = resolve(process.cwd(), ".output/public");
const read = (file: string) => readFileSync(resolve(publicDir, file), "utf8");

describe.skipIf(!existsSync(publicDir))(".output/public after pnpm build", () => {
  it.each(["index.html", "work/01-jump/index.html", "writing/index.html", "404.html", "_headers"])(
    "contains %s",
    (file) => {
      expect(existsSync(resolve(publicDir, file))).toBe(true);
    },
  );

  it("inlines the head script whose hash _headers pins", () => {
    const pinned = read("_headers").match(/'sha256-([A-Za-z0-9+/=]+)'/)?.[1];
    const inline = [...read("index.html").matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? "");
    const hashes = inline.map((src) => createHash("sha256").update(src).digest("base64"));
    expect(pinned).toBeTruthy();
    expect(hashes).toContain(pinned);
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

  // Studio builds its forms from the collection JSON schema shipped in the client bundle.
  it("gives Studio a media picker and a required value for the About portrait src", () => {
    const chunks = readdirSync(resolve(publicDir, "_nuxt")).filter((f) => f.endsWith(".js"));
    const schema = /portrait:\{type:.object.,properties:\{src:\{([^}]*\}){0,3}[^}]*\}/;
    const src = chunks.map((f) => read(`_nuxt/${f}`).match(schema)?.[0]).find(Boolean) ?? "";
    expect(src).toMatch(/minLength:1/);
    expect(src).toMatch(/\$content:\{editor:\{input:.media.\}\}/);
  });
});
