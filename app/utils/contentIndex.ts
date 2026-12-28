import type { ContentIndexRows } from "#shared/types/content";
import type { ProjectRef, ResumePostRef } from "~/utils/resumeDispatcher";

type ProjectRow = ContentIndexRows["projects"][number];
type PostRow = ContentIndexRows["posts"][number];

export function toProjectRef({ stem, ...rest }: ProjectRow): ProjectRef {
  return { slug: stem.replace(/^work\//, ""), ...rest };
}

export function toPostRef({ stem, ...rest }: PostRow): ResumePostRef {
  return { slug: stem.replace(/^writing\//, ""), ...rest };
}
