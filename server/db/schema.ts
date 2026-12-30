import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { AboutData, ResumeData, SiteData, WorkData, WritingData } from "../../shared/schemas";
import type { MinimarkBody } from "../../shared/types/content";

/** Singleton tables hold exactly one row, with this id. */
export const SINGLETON_ID = 1;

/** The `draft` column: unpublished edits, kept apart from the published columns. */
export type Draft<T> = { data: T; bodyMd?: string };

export type PublishStatus = "draft" | "published";

const ts = (name: string) => integer(name, { mode: "timestamp_ms" });

/** Draft and publish bookkeeping shared by every content table. */
const draftColumns = <T>() => ({
  draft: text("draft", { mode: "json" }).$type<Draft<T>>(),
  draftUpdatedAt: ts("draft_updated_at"),
  publishedAt: ts("published_at"),
});

const bodyColumns = {
  bodyMd: text("body_md"),
  bodyAst: text("body_ast", { mode: "json" }).$type<MinimarkBody>(),
};

const singleton = <T>() => ({
  id: integer("id").primaryKey(),
  data: text("data", { mode: "json" }).$type<T>(),
  ...draftColumns<T>(),
});

export const about = sqliteTable("about", {
  ...singleton<AboutData>(),
  ...bodyColumns,
});

export const site = sqliteTable("site", singleton<SiteData>());

export const resume = sqliteTable("resume", singleton<ResumeData>());

// Published columns are nullable: a never-published row has only `draft`.
export const work = sqliteTable("work", {
  slug: text("slug").primaryKey(),
  status: text("status").$type<PublishStatus>().notNull().default("draft"),
  title: text("title"),
  year: integer("year"),
  role: text("role"),
  stack: text("stack", { mode: "json" }).$type<WorkData["stack"]>(),
  cover: text("cover"),
  featured: integer("featured", { mode: "boolean" }),
  summary: text("summary"),
  links: text("links", { mode: "json" }).$type<WorkData["links"]>(),
  ...bodyColumns,
  ...draftColumns<WorkData>(),
});

export const writing = sqliteTable("writing", {
  slug: text("slug").primaryKey(),
  status: text("status").$type<PublishStatus>().notNull().default("draft"),
  title: text("title"),
  date: text("date"),
  tags: text("tags", { mode: "json" }).$type<WritingData["tags"]>(),
  excerpt: text("excerpt"),
  ...bodyColumns,
  ...draftColumns<WritingData>(),
});

/**
 * One row that names the state of the published content. Triggers (migration 0001) replace the token on every
 * write to a published column, whoever writes. The edge cache keys on it, so a change shows on the next request.
 */
export const contentVersion = sqliteTable("content_version", {
  id: integer("id").primaryKey(),
  token: text("token").notNull(),
});
