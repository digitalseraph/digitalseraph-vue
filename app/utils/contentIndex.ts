import type { ProjectRef, ResumePostRef } from "~/utils/resumeDispatcher";

interface ProjectRow {
  stem: string;
  title: string;
  year: number;
  role: string;
  stack: string[];
  summary: string;
}

interface PostRow {
  stem: string;
  title: string;
  date: string;
  excerpt: string | null;
  tags: string[];
}

export function toProjectRef({ stem, ...rest }: ProjectRow): ProjectRef {
  return { slug: stem.replace(/^work\//, ""), ...rest };
}

export function toPostRef({ stem, ...rest }: PostRow): ResumePostRef {
  return { slug: stem.replace(/^writing\//, ""), ...rest };
}
