// @vitest-environment nuxt
import { describe, it, expect } from "vitest";
import { createError } from "h3";
import { registerEndpoint } from "@nuxt/test-utils/runtime";
import { ref } from "vue";
import { fetchOrNull, throwIfLoadFailed } from "~/utils/fetchContent";

registerEndpoint("/api/test/missing", () => {
  throw createError({ statusCode: 404 });
});
registerEndpoint("/api/test/broken", () => {
  throw createError({ statusCode: 500 });
});
registerEndpoint("/api/test/ok", () => ({ title: "Jump" }));

describe("fetchOrNull", () => {
  it("returns the body on 200", async () => {
    expect(await fetchOrNull("/api/test/ok")).toEqual({ title: "Jump" });
  });

  it("returns null on 404", async () => {
    expect(await fetchOrNull("/api/test/missing")).toBeNull();
  });

  it("rethrows a 500", async () => {
    await expect(fetchOrNull("/api/test/broken")).rejects.toMatchObject({ statusCode: 500 });
  });
});

describe("throwIfLoadFailed", () => {
  it("does nothing when the read succeeded", () => {
    expect(() => throwIfLoadFailed(ref(undefined))).not.toThrow();
  });

  it("throws a fatal error with the read's status", () => {
    expect(() => throwIfLoadFailed(ref({ statusCode: 503 }))).toThrow(expect.objectContaining({ statusCode: 503, fatal: true }));
  });

  it("is a 500 when the error has no status", () => {
    expect(() => throwIfLoadFailed(ref(new Error("boom")))).toThrow(expect.objectContaining({ statusCode: 500 }));
  });
});
