// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { H3Event } from "h3";
import { readSlug } from "../../server/utils/slugParam";

const eventWith = (slug?: string) => ({ context: { params: slug === undefined ? {} : { slug } } }) as unknown as H3Event;

describe("readSlug", () => {
  it.each(["01-JUMP", "..%2Fabout", "a/b", "", "x".repeat(101)])("rejects %s with 404", (slug) => {
    expect(() => readSlug(eventWith(slug))).toThrowError(expect.objectContaining({ statusCode: 404 }));
  });

  it("rejects a missing param with 404", () => {
    expect(() => readSlug(eventWith())).toThrowError(expect.objectContaining({ statusCode: 404 }));
  });

  it("accepts a valid slug", () => {
    expect(readSlug(eventWith("01-jump"))).toBe("01-jump");
  });
});
