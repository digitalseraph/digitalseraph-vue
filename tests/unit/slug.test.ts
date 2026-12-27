import { describe, it, expect } from "vitest";
import { stemToSlug } from "~/utils/slug";

describe("stemToSlug", () => {
  it("returns the last path segment", () => {
    expect(stemToSlug("work/01-project-one")).toBe("01-project-one");
  });

  it("returns a bare stem unchanged", () => {
    expect(stemToSlug("about")).toBe("about");
  });

  it("returns an empty string for an empty stem", () => {
    expect(stemToSlug("")).toBe("");
  });
});
