import { describe, expect, it } from "vitest";
import { COLUMNS_FROM, layOut, type Place } from "~/themes/query/engine/layout";
import { GROUP_BY, group, jobsWith, kindsOf, OTHER, rowsOf, select, yearsIn } from "~/themes/query/engine/table";

const job = (company: string, start: string, end: string, tech: string[]) => ({ role: "Dev", company, location: "x", start, end, bullets: ["x"], tech });
const resume = {
  experience: [
    job("Old", "2013-04", "2016-01", ["PHP", "MySQL", "PHP"]),
    job("Now", "2021-05", "present", ["Vue.js", "PHP", "Postgres", "Quill"]),
    job("Short", "2020-02", "2020-05", ["Java", "Docker"]),
  ],
  skills: [
    { group: "Languages", items: ["PHP", "Java", "JavaScript"] },
    { group: "Frameworks", items: ["Vue.js"] },
    { group: "Databases", items: ["MySQL", "PostgreSQL"] },
    { group: "Cloud", items: ["Docker"] },
  ],
} as never;
const rows = rowsOf(resume);

describe("the résumé as a table", () => {
  it("has one row for a technology in a job, newest job first", () => {
    expect(rows.map((r) => r.technology)).toEqual(["Vue.js", "PHP", "Postgres", "Quill", "Java", "Docker", "PHP", "MySQL"]);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    expect([...new Set(rows.map((r) => r.years))]).toEqual(["2021 to now", "2020", "2013 to 2016"]);
  });

  it("takes the kind from the skills, also for another spelling", () => {
    const kind = (t: string) => rows.find((r) => r.technology === t)!.kind;
    expect([kind("Java"), kind("Postgres"), kind("Quill")]).toEqual(["Languages", "Databases", OTHER]);
    expect(kindsOf(rows).at(-1)).toBe(OTHER);
  });

  it("answers a query", () => {
    expect(yearsIn(rows)).toEqual([2013, 2020, 2021]);
    expect(select(rows, { since: 2020, kind: "Languages", by: "job" }).map((r) => r.technology)).toEqual(["PHP", "Java"]);
    expect(group(rows, "job").map((g) => [g.name, g.note])).toEqual([["Now", "2021 to now"], ["Short", "2020"], ["Old", "2013 to 2016"]]);
    expect(group(rows, "technology")[0]).toMatchObject({ name: "PHP", note: "2 jobs" });
    expect(group(rows, "kind")[0]).toMatchObject({ name: "Languages", note: "3 rows" });
    expect(jobsWith(rows, "PHP")).toEqual(["Now", "Old"]);
  });

  it("keeps two jobs at one company apart", () => {
    const twice = rowsOf({ experience: [job("Now", "2024-01", "present", ["PHP"]), job("Now", "2021-01", "2024-01", ["PHP"]), { ...job("Now", "2021-01", "2021-06", ["PHP"]), role: "Intern" }], skills: [] } as never);
    expect(new Set(twice.map((r) => r.id)).size).toBe(3);
    expect(group(twice, "job").map((g) => g.note)).toEqual(["2024 to now", "2021 to 2024", "2021"]);
    expect(jobsWith(twice, "PHP")).toHaveLength(3);
  });

  it("is empty without a résumé", () => expect(rowsOf(null)).toEqual([]));
});

describe("the places of the tiles", () => {
  const overlap = (a: Place, b: Place): boolean => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;

  describe.each([320, 700, COLUMNS_FROM, 1400])("at %i px", (width) => {
    it.each(GROUP_BY)("by %s: inside the board, and none on another", (by) => {
      const { tiles, height } = layOut(group(rows, by), by, width, 400);
      const places = [...tiles.values()];
      expect(places.length).toBe(rows.length);
      for (const p of places) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x + p.width).toBeLessThanOrEqual(width + 0.5);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y + p.height).toBeLessThanOrEqual(height + 0.5);
      }
      const pairs = places.flatMap((a, i) => places.slice(i + 1).map((b) => [a, b] as const));
      expect(pairs.filter(([a, b]) => overlap(a, b))).toEqual([]);
    });
  });

  it("gives a job with many technologies more room, not a taller board", () => {
    const many = rowsOf({ experience: [job("Big", "2021-01", "present", Array.from({ length: 24 }, (_, i) => `T${i}`)), job("Small", "2019-01", "2020-01", ["PHP"])], skills: [] } as never);
    const { labels, height } = layOut(group(many, "job"), "job", 1400, 400);
    expect(height).toBe(400);
    expect(labels[0]!.width).toBeGreaterThan(labels[1]!.width);
  });

  it("gives every tile room for its year on a phone, also with nine jobs", () => {
    const nine = rowsOf({ experience: Array.from({ length: 9 }, (_, i) => job(`Job ${i}`, `20${10 + i}-01`, "present", ["PHP"])), skills: [] } as never);
    const { tiles } = layOut(group(nine, "technology"), "technology", 288, 400);
    for (const p of tiles.values()) expect(p.width).toBeGreaterThanOrEqual(48);
  });

  it("is an empty board for an empty answer", () => expect(layOut([], "job", 900, 400)).toEqual({ tiles: new Map(), labels: [], height: 400 }));
});
