import { describe, expect, it } from "vitest";
import { MAX_TITLE_LENGTH, SLUG_PATTERN } from "#shared/itemRules";
import { checkNewItem, createFailure, localDate, suggestSlug } from "~/utils/admin/newItem";

describe("localDate", () => {
  // Late in the evening, when it is already tomorrow in UTC for the west, and early for the east.
  it.each([
    [new Date(2026, 0, 2, 23, 59), "2026-01-02"],
    [new Date(2026, 10, 30, 0, 1), "2026-11-30"],
    [new Date(2026, 11, 31, 23, 59), "2026-12-31"],
  ])("is the author's own date: %s", (now, date) => {
    expect(localDate(now)).toBe(date);
  });
});

describe("suggestSlug", () => {
  it("starts a post with the date it is given", () => {
    expect(suggestSlug("writing", "Hello, World!", "2026-01-02")).toBe("2026-01-02-hello-world");
  });

  it("is the title alone for a project", () => {
    expect(suggestSlug("work", "Hello, World!", "2026-01-02")).toBe("hello-world");
  });

  it.each(["work", "writing"] as const)("is empty for %s when the title has nothing to offer", (type) => {
    expect(suggestSlug(type, "日本語", "2026-01-02")).toBe("");
    expect(suggestSlug(type, "", "2026-01-02")).toBe("");
  });

  it("is always one that the server takes", () => {
    expect(suggestSlug("writing", "x".repeat(300), "2026-01-02")).toMatch(SLUG_PATTERN);
  });
});

describe("checkNewItem", () => {
  it("finds nothing wrong with a title and a slug", () => {
    expect(checkNewItem({ title: "A", slug: "a" })).toEqual({});
  });

  it("asks for what is missing", () => {
    expect(checkNewItem({ title: "", slug: "" })).toEqual({ title: "Enter a title.", slug: "Enter a slug." });
  });

  it("refuses a title that the server would", () => {
    expect(checkNewItem({ title: "x".repeat(MAX_TITLE_LENGTH), slug: "a" })).toEqual({});
    expect(checkNewItem({ title: "x".repeat(MAX_TITLE_LENGTH + 1), slug: "a" }).title).toBe("Use 200 characters at most.");
  });

  it.each(["Upper", "a b", "-a", "a/b", "é", "a".repeat(101)])("refuses the slug %j", (slug) => {
    expect(checkNewItem({ title: "A", slug })).toEqual({
      slug: "Use lowercase letters, digits and hyphens only, 100 at most. Start with a letter or a digit.",
    });
  });
});

describe("createFailure", () => {
  it("shows a taken slug at its field", () => {
    expect(createFailure(409)).toEqual({ slug: "That slug is taken" });
  });

  it.each([
    [undefined, /did not answer\. The item may or may not be created/],
    [401, /session has ended/],
    [400, /^Not created/],
    [500, /^Not created/],
  ])("says what happened for %s", (status, sentence) => {
    expect(createFailure(status)).toEqual({ form: expect.stringMatching(sentence) });
  });
});
