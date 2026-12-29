import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { HEAD_SCRIPT } from "../../app/themes/headScript";
import { readHeaderRule } from "../../app/utils/headersFile";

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

  it("forbids framing on every path (the admin editor will overlay public pages once signed in)", () => {
    expect(readHeaderRule(headers, "/*")["X-Frame-Options"]).toBe("DENY");
  });
});

describe("Content-Security-Policy-Report-Only", () => {
  const headers = read("public/_headers");
  const hash = createHash("sha256").update(HEAD_SCRIPT).digest("base64");

  it("allows the head script by its current hash", () => {
    expect(headers).toContain(`script-src 'self' 'sha256-${hash}'`);
  });

  it("is report-only and sits in the /* block", () => {
    const block = headers.split(/\n\n/).find((b) => b.split("\n").includes("/*")) ?? "";
    expect(block).toContain("Content-Security-Policy-Report-Only: default-src 'self'");
    expect(block).toContain("frame-ancestors 'none'");
  });
});

describe("wrangler.toml assets", () => {
  const wrangler = read("wrangler.toml");

  it("drops trailing-slash redirects", () => {
    expect(wrangler).toContain('html_handling = "drop-trailing-slash"');
  });

  it("sends unmatched requests to the Worker", () => {
    expect(wrangler).not.toContain("not_found_handling");
  });
});

describe("Workers preset", () => {
  const nuxtConfig = read("nuxt.config.ts");
  const wrangler = read("wrangler.toml");

  it("builds with the cloudflare_module Nitro preset", () => {
    expect(nuxtConfig).toContain('preset: "cloudflare_module"');
  });

  it("does not prerender pages", () => {
    expect(nuxtConfig).not.toMatch(/\bprerender\s*:/);
  });

  it("runs the Nitro server entry and serves the prerendered output as assets", () => {
    expect(wrangler).toMatch(/^main = "\.\/worker\/index\.mjs"$/m);
    expect(readFileSync("worker/index.mjs", "utf8")).toContain('from "../.output/server/index.mjs"');
    // Otherwise Cloudflare's builder deploys a generated config that skips the wrapper.
    expect(readFileSync("nuxt.config.ts", "utf8")).toContain("deployConfig: false");
    expect(wrangler).toMatch(/^directory = "\.\/\.output\/public"$/m);
  });

  it("enables nodejs_compat, which Nitro reads to turn on node:crypto", () => {
    expect(wrangler).toMatch(/^compatibility_flags = \["nodejs_compat"\]$/m);
  });

  // The rate limit and the edge cache only work on the site's own domains.
  it("is not served on workers.dev", () => {
    // Keys below the first [table] belong to that table.
    const topLevel = wrangler.split(/^\[/m)[0]!;
    expect(topLevel).toMatch(/^workers_dev = false$/m);
    expect(topLevel).toMatch(/^preview_urls = false$/m);
  });

  it("binds D1 as DB, the binding the content API reads", () => {
    const block = wrangler.split("[[d1_databases]]")[1] ?? "";
    expect(block).toMatch(/^binding = "DB"$/m);
    expect(block).toMatch(/^database_id = "[0-9a-f-]{36}"$/m);
  });

  it("binds the MEDIA R2 bucket", () => {
    const block = wrangler.split("[[r2_buckets]]")[1] ?? "";
    expect(block).toMatch(/^binding = "MEDIA"$/m);
    expect(block).toMatch(/^bucket_name = "digitalseraph-vue-media"$/m);
  });

  it("has no Studio routes or module", () => {
    expect(read("wrangler.toml")).not.toContain("run_worker_first");
    expect(read("nuxt.config.ts")).not.toMatch(/nuxt-studio|_studio/);
    expect(JSON.parse(read("package.json")).dependencies).not.toHaveProperty("nuxt-studio");
  });
});

describe("repo content", () => {
  it("keeps no content files in the repo", () => {
    expect(existsSync("content")).toBe(false);
  });
});

describe("admin secrets", () => {
  it("documents every admin secret", () => {
    // Arrange: the names the Worker reads, from the one place that types them.
    const required = read("server/utils/adminConfig.ts").match(/ADMIN_[A-Z_]+(?=\?: string)/g) ?? [];
    const example = read(".env.example");
    const runbook = existsSync("docs/runbooks/admin.md") ? read("docs/runbooks/admin.md") : "";

    // Assert
    expect(required).toHaveLength(5);
    for (const name of required) {
      expect(example, `${name} in .env.example`).toContain(`${name}=`);
      expect(runbook, `${name} in docs/runbooks/admin.md`).toContain(name);
    }
  });
});
