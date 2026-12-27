// @vitest-environment nuxt
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import DbBoard from "~/themes/departures-board/components/DbBoard.vue";

const rows = [
  { text: "David Miller", as: "h1" as const, size: "name" as const },
  { text: "Senior engineer", as: "h2" as const, size: "title" as const },
  { text: "Open to work", as: "p" as const, size: "status" as const },
];

describe("DbBoard", () => {
  it("renders each row as its element with the size class", async () => {
    const w = await mountSuspended(DbBoard, { props: { rows, enter: false } });
    expect(w.find("h1.db-board__row--name").exists()).toBe(true);
    expect(w.find("h2.db-board__row--title").exists()).toBe(true);
    expect(w.find("p.db-board__row--status").exists()).toBe(true);
  });

  it("keeps the source text in the sr-only span", async () => {
    const w = await mountSuspended(DbBoard, { props: { rows, enter: false } });
    const row = w.find("h1");
    expect(row.find(".sr-only").text()).toBe("David Miller");
  });

  it("hides the tiles from assistive tech", async () => {
    const w = await mountSuspended(DbBoard, { props: { rows, enter: false } });
    expect(w.find("h1 [aria-hidden='true']").exists()).toBe(true);
    expect(w.find("h1 [aria-hidden='true']").text()).toBe("DavidMiller");
  });

  it("renders one word group per word", async () => {
    const w = await mountSuspended(DbBoard, { props: { rows, enter: false } });
    expect(w.findAll(".db-board__word")).toHaveLength(2 + 2 + 3);
  });

  it("styles word groups as nowrap", () => {
    const css = readFileSync("app/themes/departures-board/components/DbBoard.vue", "utf8");
    const start = css.indexOf(".db-board__word {");
    expect(start).toBeGreaterThan(-1);
    expect(css.slice(start, css.indexOf("}", start))).toContain("white-space: nowrap");
  });

  it("sets no --d and no data-enter when enter is false", async () => {
    const w = await mountSuspended(DbBoard, { props: { rows, enter: false } });
    expect(w.html()).not.toContain("--d");
    expect(w.attributes("data-enter")).toBeUndefined();
  });

  it("sets unitless --d per glyph and data-enter when enter is true", async () => {
    const w = await mountSuspended(DbBoard, { props: { rows, enter: true } });
    expect(w.attributes("data-enter")).toBeDefined();
    const glyphs = w.findAll(".db-board__glyph");
    expect(glyphs[0]!.attributes("style")).toContain("--d: 0");
    expect(glyphs[1]!.attributes("style")).toMatch(/--d: 18/);
    expect(glyphs.every((g) => /--d: [\d.]+;?$/.test(g.attributes("style")!.trim()))).toBe(true);
  });
});
