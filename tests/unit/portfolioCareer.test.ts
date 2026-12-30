import { describe, expect, it } from "vitest";
import { careerOf, timelineOf, topTechnologies, yearOf } from "~/themes/portfolio/engine/career";
import { showcaseOf } from "~/themes/portfolio/showcase";

const job = (company: string, start: string, end: string, tech: string[] = ["PHP"], role = "Dev") => ({ company, start, end, tech, role, location: "x", bullets: ["x"] });
const RESUME = [
  job("Old", "2013-04", "2016-01", ["PHP", "PHP", "Drupal"]),
  job("Beside", "2014-01", "2016-01", ["PHP", "Magento"]),
  job("Short", "2020-02", "2020-05", ["PHP", "React"]),
  job("Now", "2021-05", "present", ["Vue.js", "Kubernetes", "Jira"]),
];
const jobs = careerOf(RESUME, "2026-12");

describe("the career", () => {
  it("is newest first, in words and in numbers", () => {
    expect(jobs.map((j) => [j.company, j.years])).toEqual([["Now", "2021 to now"], ["Short", "2020"], ["Beside", "2014 to 2016"], ["Old", "2013 to 2016"]]);
    expect(yearOf("2021-07")).toBe(2021.5);
    expect(jobs[0]!.to).toBeCloseTo(2027, 5);
    expect(new Set(careerOf([job("A", "2020-01", "2021-01"), job("A", "2020-01", "2021-01", [], "Lead")], "2026-12").map((j) => j.id)).size).toBe(2);
  });

  it("ranks technologies by jobs and projects, and favours what is in use", () => {
    expect(topTechnologies(jobs, [["Kubernetes", "Unknown"]])).toEqual(["Kubernetes", "PHP", "Vue.js", "Jira", "React", "Magento", "Drupal"]);
    expect(topTechnologies(jobs, [], 2)).toEqual(["PHP", "Vue.js"]);
  });
});

describe("the timeline", () => {
  it.each([360, 700, 1000, 1400])("at %i px: no name on another, and none outside", (width) => {
    const { bars, lanes } = timelineOf(jobs, width);
    expect(bars).toHaveLength(jobs.length);
    const spans = bars.map((b, i) => ({ ...b, right: Math.max(b.left + b.width, b.left + ((jobs[i]!.company.length * 8.6) / width) * 100) }));
    for (const [i, a] of spans.entries()) {
      expect(a.left).toBeGreaterThanOrEqual(0);
      expect(a.left + a.width).toBeLessThanOrEqual(100);
      expect(a.lane).toBeLessThan(lanes);
      for (const b of spans.slice(i + 1)) if (a.lane === b.lane) expect(a.right <= b.left || b.right <= a.left).toBe(true);
    }
  });

  it("numbers its years, and is empty without jobs", () => {
    expect(timelineOf(jobs, 1000).years.map((y) => y.year)).toEqual([2013, 2015, 2017, 2019, 2021, 2023, 2025]);
    expect(timelineOf([], 1000)).toEqual({ bars: [], years: [], lanes: 0 });
  });
});

describe("the showcase", () => {
  it("knows the published projects, and nothing of a new one", () => {
    for (const slug of ["01-jump", "02-thrivee", "03-gofan", "04-trpz", "05-editorial"]) expect(showcaseOf(slug)?.alt).toMatch(/^Illustration: /);
    expect(showcaseOf("06-new")).toBeNull();
  });
});
