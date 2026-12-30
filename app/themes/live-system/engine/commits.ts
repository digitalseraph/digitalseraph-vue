import type { ResumeItem } from "#shared/types/content";
import { DRAWINGS, plainScene, type Scene } from "./scenes";

type Job = ResumeItem["experience"][number];

export interface Commit {
  /** Seven characters that look like a hash and stay the same for a job. */
  hash: string;
  subject: string;
  /** On a branch of its own: work beside a job. */
  isFreelance: boolean;
  isHead: boolean;
  job: Job;
  /** The address of the case study, when there is one. */
  work: string | null;
  scene: Scene;
}

/** FNV-1a, as short as git prints a hash. */
export function shortHash(text: string): string {
  let hash = 0x811c9dc5;
  for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, "0").slice(0, 7);
}

/** The résumé as a commit log, newest first. `works` are the published projects a commit may link to. */
export function commitsOf(experience: readonly Job[], works: readonly string[]): Commit[] {
  return [...experience]
    .sort((a, b) => b.start.localeCompare(a.start))
    .map((job, index, jobs) => {
      const drawing = DRAWINGS.find(({ company }) => company.test(job.company));
      // After a promotion only the newer job is about the project.
      const isRepeat = jobs.slice(0, index).some((newer) => drawing?.company.test(newer.company));
      const about = isRepeat ? undefined : drawing;
      return {
        hash: shortHash(`${job.company} ${job.start} ${job.role}`),
        subject: about?.subject ?? `Join ${job.company} as ${job.role}`,
        isFreelance: job.freelance ?? false,
        isHead: index === 0,
        job,
        work: about?.work && works.includes(about.work) ? about.work : null,
        scene: drawing?.scene ?? plainScene(job.company),
      };
    });
}
