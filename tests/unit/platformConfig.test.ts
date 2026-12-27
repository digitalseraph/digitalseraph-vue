import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(resolve(process.cwd(), file), "utf8");

describe("public/_headers", () => {
  const headers = read("public/_headers");

  it("caches hashed Nuxt assets as immutable", () => {
    expect(headers).toContain("/_nuxt/*");
    expect(headers).toContain("Cache-Control: public, max-age=31536000, immutable");
  });

  it("revalidates build manifests instead of caching them immutably", () => {
    expect(headers).toContain("/_nuxt/builds/*");
    expect(headers).toContain("! Cache-Control");
    expect(headers).toContain("Cache-Control: public, max-age=0, must-revalidate");
  });

  it("caches fonts for 30 days", () => {
    expect(headers).toContain("/fonts/*");
    expect(headers).toContain("max-age=2592000");
  });

  it("sets security headers on every path", () => {
    expect(headers).toContain("/*");
    expect(headers).toContain("Strict-Transport-Security: max-age=31536000; includeSubDomains");
    expect(headers).toContain("X-Content-Type-Options: nosniff");
    expect(headers).toContain("Referrer-Policy: strict-origin-when-cross-origin");
    expect(headers).toContain("Permissions-Policy: camera=(), microphone=(), geolocation=()");
  });
});

describe("wrangler.toml assets", () => {
  const wrangler = read("wrangler.toml");

  it("drops trailing-slash redirects", () => {
    expect(wrangler).toContain('html_handling = "drop-trailing-slash"');
  });

  it("serves 404.html for unknown paths", () => {
    expect(wrangler).toContain('not_found_handling = "404-page"');
  });
});
