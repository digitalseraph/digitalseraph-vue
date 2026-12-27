import { describe, it, expect } from "vitest";
import { toProjectRef, toPostRef } from "~/utils/contentIndex";

describe("toProjectRef", () => {
  it("strips the work/ prefix and keeps the listed fields", () => {
    expect(
      toProjectRef({ stem: "work/01-jump", title: "Jump", year: 2023, role: "Lead", stack: ["Vue"], summary: "s" }),
    ).toEqual({ slug: "01-jump", title: "Jump", year: 2023, role: "Lead", stack: ["Vue"], summary: "s" });
  });
});

describe("toPostRef", () => {
  it("strips the writing/ prefix and keeps tags", () => {
    expect(
      toPostRef({ stem: "writing/hello", title: "Hello", date: "2026-03-12", excerpt: "e", tags: ["a"] }),
    ).toEqual({ slug: "hello", title: "Hello", date: "2026-03-12", excerpt: "e", tags: ["a"] });
  });
});
