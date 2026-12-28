// @vitest-environment nuxt
import { describe, it, expect } from "vitest";
import { hasPayloadErrors, NO_STORE } from "~/utils/payloadErrors";

describe("hasPayloadErrors", () => {
  it("is false when every async data read succeeded", () => {
    expect(hasPayloadErrors({ _errors: { "content-index": null, resume: undefined } })).toBe(false);
    expect(hasPayloadErrors({})).toBe(false);
  });

  it("is true when any read failed", () => {
    expect(hasPayloadErrors({ _errors: { "content-index": null, resume: { statusCode: 500 } } })).toBe(true);
  });

  it("is true when the payload carries a page error", () => {
    expect(hasPayloadErrors({ error: { statusCode: 500 } })).toBe(true);
  });

  // isCacheableResponse refuses no-store, so the edge cache never keeps such a page.
  it("marks such responses no-store", () => {
    expect(NO_STORE).toContain("no-store");
  });
});
