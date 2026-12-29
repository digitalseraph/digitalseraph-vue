// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseContentRef } from "../../server/utils/contentRefParam";

describe("parseContentRef", () => {
  it.each(["about", "site", "resume"])("parses %s", (raw) => {
    expect(parseContentRef(raw)).toEqual({ type: raw });
  });

  it.each(["work/01-jump", "writing/2026-01-01-hello"])("parses %s", (raw) => {
    const [type, slug] = raw.split("/");
    expect(parseContentRef(raw)).toEqual({ type, slug });
  });

  it.each([
    "work",
    "about/x",
    "work/01-JUMP",
    "work/a/b",
    "work/a/",
    "posts/x",
    "",
    "work/" + "x".repeat(101),
    "work/%61bc",
    "work%2Fabc",
    "constructor",
  ])("rejects %s", (raw) => {
    expect(parseContentRef(raw)).toBeNull();
  });
});
