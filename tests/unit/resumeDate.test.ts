import { describe, it, expect } from "vitest";
import { fmtDate, fmtDatePrint } from "~/utils/resumeDate";

describe("fmtDate", () => {
  it("formats yyyy-mm as short month and year", () => {
    expect(fmtDate("2021-09")).toBe("Sep 2021");
  });

  it("passes 'present' through lowercase", () => {
    expect(fmtDate("present")).toBe("present");
  });

  it("falls back to the raw month when out of range", () => {
    expect(fmtDate("2021-13")).toBe("13 2021");
  });
});

describe("fmtDatePrint", () => {
  it("formats yyyy-mm as short month and year", () => {
    expect(fmtDatePrint("2019-01")).toBe("Jan 2019");
  });

  it("capitalizes 'present'", () => {
    expect(fmtDatePrint("present")).toBe("Present");
  });
});
