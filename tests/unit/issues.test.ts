import { describe, expect, it } from "vitest";
import { aboutSchema, resumeSchema, workSchema, writingSchema } from "#shared/schemas";
import { hasControl, issuesByPath, toIssues } from "~/utils/admin/issues";
import { describeSchema } from "~/utils/admin/schemaFields";

describe("issuesByPath", () => {
  it("groups issues by dotted path", () => {
    expect(
      issuesByPath([
        { path: ["experience", 0, "role"], message: "one" },
        { path: ["experience", 0, "role"], message: "two" },
        { path: ["summary"], message: "three" },
      ]),
    ).toEqual({ "experience.0.role": ["one", "two"], summary: ["three"] });
  });

  // The browser and the server run the same schema, so they report the same issue.
  it("says the same thing about a path once", () => {
    const issue = { path: ["date"], message: "date must be YYYY-MM-DD" };
    expect(issuesByPath([issue, { ...issue }])).toEqual({ date: ["date must be YYYY-MM-DD"] });
  });

  it("keeps an issue about the whole object under an empty path", () => {
    expect(issuesByPath([{ path: [], message: "m" }])).toEqual({ "": ["m"] });
  });
});

describe("toIssues", () => {
  it("keeps the path and message of each zod issue", () => {
    const result = writingSchema.safeParse({ title: "t", date: "2026-1-2", tags: ["a", 1], excerpt: "e" });
    expect(toIssues(result.error!.issues)).toEqual([
      { path: ["date"], message: "date must be YYYY-MM-DD" },
      { path: ["tags", 1], message: expect.stringContaining("expected string") },
    ]);
  });
});

describe("hasControl", () => {
  const work = describeSchema(workSchema);
  const resume = describeSchema(resumeSchema);
  const data = { stack: ["Vue"], experience: [{ bullets: ["a", "b"] }] };

  it.each([
    [["title"]],
    [["stack"]],
    [["stack", 0]],
    [["links"]],
    [["links", "live"]],
  ])("finds a control for %j in a project", (path) => {
    expect(hasControl(work, data, path)).toBe(true);
  });

  it.each([
    [["experience"]],
    [["experience", 0]],
    [["experience", 0, "role"]],
    [["experience", 0, "bullets", 1]],
  ])("finds a control for %j in the resume", (path) => {
    expect(hasControl(resume, data, path)).toBe(true);
  });

  it("finds the fields of an optional object that is not set", () => {
    expect(hasControl(describeSchema(aboutSchema), { title: "t" }, ["portrait", "src"])).toBe(true);
  });

  it.each([
    [[]],
    [["bodyMd"]],
    [["title", 0]],
    [["stack", 1]],
    [["stack", 0, "x"]],
    [["links", "docs"]],
    [["experience", 1, "role"]],
    [["experience", "x"]],
    [["experience", 0, "bullets", 2]],
  ])("finds none for %j", (path) => {
    expect(hasControl([...work, ...resume], data, path)).toBe(false);
  });
});
