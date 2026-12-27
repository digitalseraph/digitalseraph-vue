import { describe, it, expect } from "vitest";
import { fmtPostDate } from "~/utils/postDate";

describe("fmtPostDate", () => {
  it("formats an ISO date as short month, day, year", () => {
    expect(fmtPostDate("2026-03-12")).toBe("Mar 12, 2026");
  });

  it("keeps the authored day (parses as local, not UTC)", () => {
    expect(fmtPostDate("2026-01-01")).toBe("Jan 1, 2026");
  });

  it("ignores a trailing time component", () => {
    expect(fmtPostDate("2026-03-12T10:00:00Z")).toBe("Mar 12, 2026");
  });

  it("passes unknown shapes through unchanged", () => {
    expect(fmtPostDate("not-a-date")).toBe("not-a-date");
  });
});
