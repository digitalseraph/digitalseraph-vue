import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// Pages, the app shell and the error page own data, SEO and routing; every theme owns the look.
const THEME_ONLY = ["layout", "landing", "resume", "primitives", "work", "writing"].map((d) => `~/components/${d}/`);
const ALLOWED_TAGS = new Set(["ThemedView", "NuxtPage"]);

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? vueFiles(p) : p.endsWith(".vue") ? [p] : [];
  });
}

const files = [...vueFiles("app/pages"), "app/app.vue", "app/error.vue"];

describe("theme boundaries", () => {
  it.each(files)("%s imports no theme-only components", (file) => {
    const src = readFileSync(file, "utf8");
    const imported = THEME_ONLY.filter((dir) => src.includes(dir));
    expect(imported).toEqual([]);
  });

  it.each(files)("%s template uses only ThemedView and NuxtPage as components", (file) => {
    const template = readFileSync(file, "utf8").match(/<template>([\s\S]*)<\/template>/)?.[1] ?? "";
    const tags = [...template.matchAll(/<([A-Z][A-Za-z0-9]*)/g)].map((m) => m[1]!);
    expect(tags.filter((t) => !ALLOWED_TAGS.has(t))).toEqual([]);
  });
});
