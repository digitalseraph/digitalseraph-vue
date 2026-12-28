import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readHeaderRule } from "../../app/utils/headersFile";

const sample = `# leading comment
/*
  X-One: 1
# a comment inside the block
  X-Two: a: b

/_nuxt/*
  ! Cache-Control
  Cache-Control: immutable
`;

describe("readHeaderRule", () => {
  it("returns the headers of one rule, skipping comments", () => {
    expect(readHeaderRule(sample, "/*")).toEqual({ "X-One": "1", "X-Two": "a: b" });
  });

  it("skips detach lines", () => {
    expect(readHeaderRule(sample, "/_nuxt/*")).toEqual({ "Cache-Control": "immutable" });
  });

  it("throws when the rule is missing, so a renamed rule fails the build", () => {
    expect(() => readHeaderRule(sample, "/fonts/*")).toThrow(/\/fonts\/\*/);
  });

  it("reads the security headers from public/_headers", () => {
    const rule = readHeaderRule(readFileSync(resolve(process.cwd(), "public/_headers"), "utf8"), "/*");
    expect(Object.keys(rule)).toEqual([
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
      "X-Frame-Options",
      "Content-Security-Policy-Report-Only",
    ]);
  });
});
