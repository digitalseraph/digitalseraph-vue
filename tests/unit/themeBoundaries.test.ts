import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// Pages, the app shell and the error page own data, SEO and routing; every theme owns the look.
const THEME_ONLY = ["layout", "landing", "resume", "primitives", "work", "writing"].map((d) => `~/components/${d}/`);
// AdminError: the error page is shared with the admin, which renders no theme view.
// ThemeNotice: it reports a theme switch, so it has to outlive the layout that the switch replaces.
const ALLOWED_TAGS = new Set(["ThemedView", "NuxtPage", "AdminError", "ThemeNotice"]);

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? vueFiles(p) : p.endsWith(".vue") ? [p] : [];
  });
}

// The admin has its own shell, so its pages may use other components, but never a theme's.
const ADMIN_PAGES = join("app/pages/admin", "/");
const ADMIN_PREVIEW = join(ADMIN_PAGES, "preview.vue");
const pages = vueFiles("app/pages");
const adminPages = pages.filter((p) => p.startsWith(ADMIN_PAGES));
const adminFiles = [...adminPages, ...vueFiles("app/components/admin")];
const themedFiles = [...pages.filter((p) => !adminPages.includes(p)), "app/app.vue", "app/error.vue"];

describe("theme boundaries", () => {
  it.each([...themedFiles, ...adminFiles])("%s imports no theme-only components", (file) => {
    const src = readFileSync(file, "utf8");
    const imported = THEME_ONLY.filter((dir) => src.includes(dir));
    expect(imported).toEqual([]);
  });

  it.each(themedFiles)("%s template uses only the shared shell components", (file) => {
    const template = readFileSync(file, "utf8").match(/<template>([\s\S]*)<\/template>/)?.[1] ?? "";
    const tags = [...template.matchAll(/<([A-Z][A-Za-z0-9]*)/g)].map((m) => m[1]!);
    expect(tags.filter((t) => !ALLOWED_TAGS.has(t))).toEqual([]);
  });

  it("admin pages and components import no theme views", () => {
    expect(adminFiles).toContain(join("app/components/admin", "AdminError.vue"));
    expect(adminPages.length).toBeGreaterThan(0);
    const offenders = adminFiles.filter((file) => {
      const src = readFileSync(file, "utf8");
      const usesThemedView = file !== ADMIN_PREVIEW && /\bThemedView\b/.test(src);
      return usesThemedView || /["'][^"']*\/themes\/[^"'/]+\//.test(src);
    });
    expect(offenders).toEqual([]);
  });
});
