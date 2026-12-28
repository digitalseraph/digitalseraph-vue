// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

// nuxt.config.ts calls the auto-imported defineNuxtConfig; stub it to get the plain object.
vi.stubGlobal("defineNuxtConfig", <T>(config: T) => config);
const { default: config } = await import("../../nuxt.config");

describe("Nuxt Studio config", () => {
  it("loads the nuxt-studio module", () => {
    expect(config.modules).toContain("nuxt-studio");
  });

  it("edits this repo's master branch at /_studio", () => {
    expect(config.studio).toEqual({
      route: "/_studio",
      repository: {
        provider: "github",
        owner: "digitalseraph",
        repo: "digitalseraph-vue",
        // Read at build time; defaults to master.
        branch: process.env.NUXT_PUBLIC_STUDIO_REPOSITORY_BRANCH || "master",
        rootDir: "",
        private: false,
      },
      git: { commit: { messagePrefix: "content:" } },
    });
  });

  it("ships a site-relative media URL in production, not the local public/ path", () => {
    expect(config.$production?.studio?.media?.publicUrl).toBe("/");
  });

  it("keeps /_studio out of the prerendered pages and search indexes", () => {
    const routes = config.nitro?.prerender?.routes ?? [];
    expect(routes.some((r: string) => r.startsWith("/_studio"))).toBe(false);
    expect(config.nitro?.prerender?.ignore).toContain("/_studio");
    for (const rule of ["/_studio", "/_studio/**", "/__nuxt_studio/**"]) {
      expect(config.routeRules?.[rule]?.headers, rule).toEqual({ "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store" });
    }
  });

  it("is not listed in the sitemap", () => {
    expect(readFileSync("server/routes/sitemap.xml.ts", "utf8")).not.toContain("_studio");
  });

  it("does not derive a description from the first paragraph (Studio would save it)", () => {
    expect(config.content?.build?.markdown?.contentHeading).toBe(false);
  });
});

describe("wrangler.toml", () => {
  it("runs the Worker first for Studio routes, which have no prerendered asset", () => {
    // /sw.js is Studio's service worker (media drafts), registered from the site root.
    expect(readFileSync("wrangler.toml", "utf8")).toMatch(
      /^run_worker_first = \["\/_studio", "\/_studio\/\*", "\/__nuxt_studio\/\*", "\/sw\.js"\]$/m,
    );
  });
});

describe(".env.example", () => {
  it("names the Studio secrets with empty values", () => {
    const text = readFileSync(".env.example", "utf8");
    for (const name of [
      "NUXT_STUDIO_AUTH_GITHUB_CLIENT_ID",
      "NUXT_STUDIO_AUTH_GITHUB_CLIENT_SECRET",
      "NUXT_STUDIO_AUTH_GITHUB_MODERATORS",
      "NUXT_STUDIO_AUTH_SESSION_SECRET",
    ]) {
      expect(text).toMatch(new RegExp(`^${name}=$`, "m"));
    }
  });
});
