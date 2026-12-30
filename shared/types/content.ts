import type { AboutData, ResumeData, SiteData, WorkData, WritingData } from "../schemas";
import type { ThemeId } from "../themeIds";

export type MinimarkBody = {
  type: "minimark";
  value: unknown[];
  toc?: { title: string; searchDepth: number; depth: number; links: unknown[] };
};

export type AboutItem = AboutData & { body: MinimarkBody };
/** `id` and `stem` are both "work/<slug>". */
export type WorkItem = WorkData & { id: string; stem: string; body: MinimarkBody };
/** `stem` is "writing/<slug>". */
export type PostItem = WritingData & { id: string; stem: string; body: MinimarkBody };
export type ResumeItem = ResumeData;

export type Board = SiteData["board"];
/** `themes`: what visitors can choose from. */
export type SiteSettings = { theme: ThemeId; themes: ThemeId[]; board: Board | null };

export type ContentIndexRows = {
  projects: { stem: string; title: string; year: number; role: string; stack: string[]; summary: string }[];
  posts: { stem: string; title: string; date: string; excerpt: string; tags: string[] }[];
};

export type ContentType = "about" | "work" | "writing" | "site" | "resume";
export type ContentRef =
  | { type: "about" | "site" | "resume" }
  | { type: "work" | "writing"; slug: string };
