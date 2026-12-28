import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { parse } from "yaml";
import { aboutSchema, resumeSchema, siteSchema, workSchema, writingSchema } from "#shared/schemas";

const frontmatter = (path: string) => parse(readFileSync(path, "utf8").split("---")[1]!);

describe("workSchema", () => {
  it("accepts a real work frontmatter", () => {
    const data = frontmatter("tests/fixtures/content/work/01-alpha.md");
    expect(workSchema.safeParse(data).success).toBe(true);
  });

  it("defaults featured to false when absent", () => {
    const { featured: _featured, ...data } = frontmatter("tests/fixtures/content/work/01-alpha.md");
    expect(workSchema.parse(data).featured).toBe(false);
  });

  const withLinks = (links: Record<string, string>) =>
    workSchema.safeParse({ ...frontmatter("tests/fixtures/content/work/01-alpha.md"), links });

  it.each(["https://example.com", "http://example.com/a?b=c#d", "HTTPS://example.com", "/writing/jump", "/"])(
    "accepts the link %s",
    (link) => {
      expect(withLinks({ live: link, repo: link, writeup: link }).success).toBe(true);
    },
  );

  // Browsers drop tabs and newlines from an address, so "/<tab>/evil.test" would leave the site too.
  it.each([
    "javascript:alert(1)",
    " javascript:alert(1)",
    "data:text/html,x",
    "ftp://example.com",
    "example.com",
    "//evil.test",
    "/\\evil.test",
    "/\t/evil.test",
    "/a\nb",
    "https://",
    "",
  ])("rejects the link %j in every field", (link) => {
    const result = withLinks({ live: link, repo: link, writeup: link });
    expect(result.error?.issues.map(({ path, message }) => [path.join("."), message])).toEqual(
      ["links.live", "links.repo", "links.writeup"].map((path) => [
        path,
        "link must be an http:// or https:// URL, or a path that starts with one /",
      ]),
    );
  });
});

describe("writingSchema", () => {
  it("rejects a non YYYY-MM-DD date", () => {
    const result = writingSchema.safeParse({ title: "t", date: "2026-1-2", excerpt: "e" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("date must be YYYY-MM-DD");
  });
});

describe("aboutSchema", () => {
  it("rejects an empty portrait src", () => {
    const result = aboutSchema.safeParse({ title: "About", summary: "s", portrait: { src: "", alt: "x" } });
    expect(result.success).toBe(false);
  });
});

describe("siteSchema", () => {
  const board = { name: "n", title: "t", status: "s" };

  it("rejects an unknown theme", () => {
    expect(siteSchema.safeParse({ theme: "neon", board }).success).toBe(false);
  });

  it("defaults an absent theme to default", () => {
    expect(siteSchema.parse({ board }).theme).toBe("default");
  });
});

describe("resumeSchema", () => {
  const resume = parse(readFileSync("tests/fixtures/content/resume.yml", "utf8"));

  it("accepts the resume fixture", () => {
    expect(resumeSchema.safeParse(resume).success).toBe(true);
  });

  it("rejects issued 2026", () => {
    const bad = { ...resume, certifications: [{ name: "x", issued: "2026" }] };
    const result = resumeSchema.safeParse(bad);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("issued must be YYYY-MM or YYYY-MM-DD");
  });
});
