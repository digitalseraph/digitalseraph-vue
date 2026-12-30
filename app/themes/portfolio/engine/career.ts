import type { ResumeItem } from "#shared/types/content";

type Job = ResumeItem["experience"][number];

export interface CareerJob extends Job {
  id: string;
  /** "2021 to now" */
  years: string;
  /** Start and end as years with a fraction. */
  from: number;
  to: number;
}

const MONTH = 1 / 12;

/** "2021-05" as 2021.33; null for what is no month, as the résumé takes any text. */
export function yearOf(month: string): number | null {
  const [, year, m] = /^(\d{4})(?:-(\d{2}))?/.exec(month) ?? [];
  return year ? Number(year) + (Number(m ?? 1) - 1) * MONTH : null;
}

function yearsOf({ start, end }: Job): string {
  const [first, last] = [start.slice(0, 4), yearOf(end) === null ? "now" : end.slice(0, 4)];
  return first === last ? first : `${first} to ${last}`;
}

/** The jobs of the résumé, newest first. `today` ends a job that goes on, as "2026-12". */
export function careerOf(experience: readonly Job[], today: string): CareerJob[] {
  return [...experience]
    .sort((a, b) => b.start.localeCompare(a.start))
    .map((job) => {
      const now = yearOf(today)!;
      const from = yearOf(job.start) ?? now;
      return {
        ...job,
        id: `${job.company} ${job.start} ${job.role}`,
        years: yearsOf(job),
        from,
        // The last month counts in full, and a job that has yet to start has one.
        to: Math.max(yearOf(job.end) ?? now, from) + MONTH,
      };
    });
}

/**
 * What says the most about the career: one point for each job and each project that used it, one more when it is in
 * use today. Among equals, what the newest job names first.
 */
export function topTechnologies(jobs: readonly CareerJob[], stacks: readonly (readonly string[])[], limit = 12): string[] {
  const uses = new Map<string, number>();
  for (const job of jobs) {
    for (const name of new Set(job.tech)) uses.set(name, (uses.get(name) ?? 0) + (job.end === "present" ? 2 : 1));
  }
  for (const name of stacks.flat()) if (uses.has(name)) uses.set(name, uses.get(name)! + 1);
  return [...uses].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name]) => name);
}

export interface Bar {
  /** In percent of the width. */
  left: number;
  width: number;
  lane: number;
  /** The name ends with the bar, as it would run out on the right. */
  isNameAtEnd: boolean;
}
export interface Timeline {
  bars: Bar[];
  years: { year: number; left: number }[];
  lanes: number;
}

const LETTER = 8.6;
const GAP = 18;

/** One bar for each job, in the order of the jobs, in as many lanes as their names need in `width` pixels. */
export function timelineOf(jobs: readonly CareerJob[], width: number): Timeline {
  if (!jobs.length) return { bars: [], years: [], lanes: 0 };
  const first = Math.floor(Math.min(...jobs.map((j) => j.from)));
  const last = Math.max(...jobs.map((j) => j.to));
  const percent = (year: number): number => ((year - first) / (last - first)) * 100;
  const ends: number[] = [];
  const bars = [...jobs].reverse().map((job): Bar => {
    const [left, right] = [percent(job.from), percent(job.to)];
    const name = ((job.company.length * LETTER + GAP) / width) * 100;
    const isNameAtEnd = left + name > 100;
    const start = isNameAtEnd ? Math.min(left, right - name) : left;
    const free = ends.findIndex((end) => end <= start + 0.01);
    const lane = free < 0 ? ends.length : free;
    ends[lane] = Math.max(right, start + name);
    return { left, width: Math.max(right - left - 0.3, 0.3), lane, isNameAtEnd };
  });
  const step = last - first > 8 ? 2 : 1;
  const count = Math.ceil((last - first) / step);
  const years = Array.from({ length: count }, (_, i) => first + i * step).map((year) => ({ year, left: percent(year) }));
  // The last year needs room for its own number.
  return { bars: bars.reverse(), years: years.filter((y) => y.left < 97), lanes: ends.length };
}
