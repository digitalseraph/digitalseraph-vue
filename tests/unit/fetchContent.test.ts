// @vitest-environment nuxt
import { describe, it, expect } from "vitest";
import { createError } from "h3";
import { registerEndpoint } from "@nuxt/test-utils/runtime";
import { fetchOrNull } from "~/utils/fetchContent";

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
