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

describe("the cover of a project", () => {
  const COVER = "Must be a path on this site that starts with one /, such as /media/name.png";

  it.each(["/og/jump.svg", "/og/thrivee.svg", "/og/gofan.svg", "/og/trpz.svg", "/og/editorial.svg", "/media/0123abcd.png"])(
    "accepts %s",
    (cover) => {
      expect(issuesWith("work", "cover", cover)).toEqual([]);
    },
  );

  it.each(["media/x.png", "https://example.com/x.png", "//example.com/x.png", "/\\example.com/x.png", "/my photo.png", " "])(
    "refuses %j",
    (cover) => {
      expect(issuesWith("work", "cover", cover)).toEqual([["cover", COVER]]);
    },
  );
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

/** `data` with `value` at a dotted path; undefined takes the field out. */
function withValue(data: unknown, path: string, value: unknown): Record<string, unknown> {
  const copy = structuredClone(data) as Record<string, unknown>;
  const keys = path.split(".");
  const last = keys.pop()!;
  const parent = keys.reduce((at, key) => at[key] as Record<string, unknown>, copy);
  if (value === undefined && !Array.isArray(parent)) Reflect.deleteProperty(parent, last);
  else parent[last] = value;
  return copy;
}

const resume = parse(readFileSync("tests/fixtures/content/resume.yml", "utf8"));
const board = { name: "n", title: "t", status: "s" };
const VALID = {
  about: { schema: aboutSchema, data: { title: "t", summary: "s", portrait: { src: "/me.jpg", alt: "Me" } } },
  work: { schema: workSchema, data: { title: "t", year: 2024, role: "r", stack: ["Vue"], summary: "s" } },
  writing: { schema: writingSchema, data: { title: "t", date: "2026-01-02", tags: ["a"], excerpt: "e" } },
  site: { schema: siteSchema, data: { theme: "default", board } },
  resume: { schema: resumeSchema, data: resume },
};
type SchemaName = keyof typeof VALID;

const CONTACT = ["email", "github", "linkedin"];
const REQUIRED_TEXT: Record<SchemaName, string[]> = {
  about: ["title", "summary", "portrait.src", "portrait.alt"],
  work: ["title", "role", "summary", "stack.0"],
  writing: ["title", "excerpt", "tags.0"],
  site: ["board.name", "board.title", "board.status"],
  resume: [
    ...["name", "title", "location", ...CONTACT].map((key) => `header.${key}`),
    "summary",
    ...["role", "company", "location", "start", "end", "bullets.0", "tech.0"].map((key) => `experience.0.${key}`),
    ...["school", "location", "degree"].map((key) => `education.0.${key}`),
    "certifications.0.name",
    "skills.0.group",
    "skills.0.items.0",
    ...CONTACT.map((key) => `contact.${key}`),
  ],
};

function issuesWith(name: SchemaName, path: string, value: unknown) {
  const { schema, data } = VALID[name];
  const result = schema.safeParse(withValue(data, path, value));
  return result.error?.issues.map((issue) => [issue.path.join("."), issue.message]) ?? [];
}

describe("what the author is told", () => {
  it.each(Object.keys(VALID) as SchemaName[])("starts from valid data: %s", (name) => {
    expect(VALID[name].schema.safeParse(VALID[name].data).success).toBe(true);
  });

  it.each(
    (Object.keys(REQUIRED_TEXT) as SchemaName[]).flatMap((name) => REQUIRED_TEXT[name].map((path) => [name, path] as const)),
  )("%s.%s must not be empty, blank or missing", (name, path) => {
    for (const value of ["", " \n\t", undefined]) {
      expect(issuesWith(name, path, value)).toEqual([[path, "Must not be empty"]]);
    }
  });

  it("keeps the spaces around a text", () => {
    expect(workSchema.parse(withValue(VALID.work.data, "title", "  t  ")).title).toBe("  t  ");
  });

  it("leaves optional text alone", () => {
    expect(issuesWith("work", "cover", "")).toEqual([]);
    expect(issuesWith("resume", "header.subtitle", "")).toEqual([]);
  });

  it.each([
    ["work", "year"],
    ["resume", "education.0.year"],
  ] as const)("%s.%s must be a number", (name, path) => {
    for (const value of [undefined, "20x4"]) {
      expect(issuesWith(name, path, value)).toEqual([[path, "Must be a number"]]);
    }
  });

  it("names the choice of theme, without zod's list of ids", () => {
    expect(issuesWith("site", "theme", "neon")).toEqual([["theme", "Must be one of the themes in the list"]]);
  });

  // A resume or site that was never saved starts as {}, and the form shows all its groups and lists.
  it("asks for a missing group or list in the same way", () => {
    expect(issuesWith("site", "board", undefined)).toEqual([["board", "Must be filled in"]]);
    const messages = Object.fromEntries(
      resumeSchema.safeParse({}).error!.issues.map((issue) => [issue.path.join("."), issue.message]),
    );
    const list = "Must be a list, so add an item";
    expect(messages).toEqual({
      header: "Must be filled in",
      summary: "Must not be empty",
      experience: list,
      education: list,
      certifications: list,
      skills: list,
      contact: "Must be filled in",
    });
    expect(issuesWith("work", "stack", undefined)).toEqual([["stack", list]]);
  });
});
