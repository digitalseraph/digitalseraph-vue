import type { ResumeItem } from "#shared/types/content";

/** One technology in one job. */
export interface Row {
  id: string;
  technology: string;
  kind: string;
  job: string;
  /** Tells two jobs at one company apart. */
  jobId: string;
  /** "2021 to now" */
  years: string;
  since: number;
  isCurrent: boolean;
}

export const GROUP_BY = ["job", "kind", "technology"] as const;
export type GroupBy = (typeof GROUP_BY)[number];

export interface Query {
  since: number;
  /** Empty for any. */
  kind: string;
  by: GroupBy;
}

export interface Group {
  key: string;
  name: string;
  note: string;
  rows: Row[];
}

export const OTHER = "Other";
/** Grouped by technology the list would go on and on: the most used ones. */
export const MOST_USED = 16;

const yearOf = (date: string): number => Number(date.slice(0, 4));

function yearsOf(start: string, end: string): string {
  const [from, to] = [start.slice(0, 4), end === "present" ? "now" : end.slice(0, 4)];
  return from === to ? from : `${from} to ${to}`;
}

/** The skill group that names a technology, also when it writes it a little differently ("Postgres", "PostgreSQL"). */
function kindFinder(resume: ResumeItem | null | undefined): (technology: string) => string {
  const kinds = (resume?.skills ?? []).flatMap(({ group, items }) => items.map((item) => [item.toLowerCase(), group] as const));
  const isAlike = (a: string, b: string): boolean => (b.length > 2 && a.startsWith(b)) || (b.length > 3 && a.endsWith(b));
  return (technology) => {
    const name = technology.toLowerCase();
    const found = kinds.find(([item]) => item === name) ?? kinds.find(([item]) => isAlike(name, item) || isAlike(item, name));
    return found?.[1] ?? OTHER;
  };
}

/** The résumé as a table, newest job first. The kind of a technology is its group among the skills. */
export function rowsOf(resume: ResumeItem | null | undefined): Row[] {
  const kindOf = kindFinder(resume);
  return [...(resume?.experience ?? [])]
    .sort((a, b) => b.start.localeCompare(a.start))
    .flatMap((job) => {
      const jobId = `${job.company} ${job.start} ${job.role}`;
      return [...new Set(job.tech)].map((technology) => ({
        id: `${jobId} ${technology}`,
        technology,
        kind: kindOf(technology),
        job: job.company,
        jobId,
        years: yearsOf(job.start, job.end),
        since: yearOf(job.start),
        isCurrent: job.end === "present",
      }));
    });
}

export const kindsOf = (rows: readonly Row[]): string[] => {
  const kinds = [...new Set(rows.map((r) => r.kind))];
  return [...kinds.filter((k) => k !== OTHER), ...kinds.filter((k) => k === OTHER)];
};
export const yearsIn = (rows: readonly Row[]): number[] => [...new Set(rows.map((r) => r.since))].sort((a, b) => a - b);

export const select = (rows: readonly Row[], { since, kind }: Query): Row[] => rows.filter((r) => r.since >= since && (!kind || r.kind === kind));

const count = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

export function group(rows: readonly Row[], by: GroupBy): Group[] {
  const groups = new Map<string, Row[]>();
  const keyOf = (row: Row): string => (by === "job" ? row.jobId : row[by]);
  for (const row of rows) groups.set(keyOf(row), [...(groups.get(keyOf(row)) ?? []), row]);
  const all = [...groups].map(([key, members]) => ({
    key,
    name: members[0]![by],
    note: by === "job" ? members[0]!.years : by === "kind" ? count(members.length, "row") : count(members.length, "job"),
    rows: members,
  }));
  if (by === "job") return all;
  const byCount = all.sort((a, b) => b.rows.length - a.rows.length);
  return by === "technology" ? byCount.slice(0, MOST_USED) : byCount;
}

/** The companies of the jobs that used a technology; a job has a technology once. */
export const jobsWith = (rows: readonly Row[], technology: string): string[] => rows.filter((r) => r.technology === technology).map((r) => r.job);
