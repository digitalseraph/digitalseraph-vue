import { and, asc, desc, eq } from "drizzle-orm";
import { SINGLETON_ID, about, resume, site, work, writing } from "../db/schema";
import { siteSchema } from "../../shared/schemas";
import type {
  AboutItem,
  ContentIndexRows,
  MinimarkBody,
  PostItem,
  ResumeItem,
  SiteSettings,
  WorkItem,
} from "../../shared/types/content";
import { THEME_IDS, isThemeId, offeredThemes } from "../../shared/themeIds";
import type { Db } from "./db";

// Every read here uses published columns only; drafts never leave the admin.

const EMPTY_BODY: MinimarkBody = { type: "minimark", value: [] };
const DEFAULT_SITE: SiteSettings = { theme: "default", themes: [...THEME_IDS], board: null };

// Public reads select these projections, never `select()`, so draft and markdown columns
// (`draft`, `draft_updated_at`, `body_md`) are never even loaded for a page or API response.
const publishedWork = {
  slug: work.slug,
  title: work.title,
  year: work.year,
  role: work.role,
  stack: work.stack,
  cover: work.cover,
  featured: work.featured,
  summary: work.summary,
  links: work.links,
  bodyAst: work.bodyAst,
};
const publishedPost = {
  slug: writing.slug,
  title: writing.title,
  date: writing.date,
  tags: writing.tags,
  excerpt: writing.excerpt,
  bodyAst: writing.bodyAst,
};
const publishedAbout = { data: about.data, bodyAst: about.bodyAst };

type WorkRow = Pick<typeof work.$inferSelect, keyof typeof publishedWork>;
type WritingRow = Pick<typeof writing.$inferSelect, keyof typeof publishedPost>;

const isPublishedWork = eq(work.status, "published");
const isPublishedPost = eq(writing.status, "published");

// A published row has every required column, so the non-null assertions hold.
function toWorkItem(row: WorkRow): WorkItem {
  const stem = `work/${row.slug}`;
  return {
    id: stem,
    stem,
    title: row.title!,
    year: row.year!,
    role: row.role!,
    stack: row.stack ?? [],
    cover: row.cover ?? undefined,
    featured: row.featured ?? false,
    summary: row.summary!,
    links: row.links ?? undefined,
    body: row.bodyAst ?? EMPTY_BODY,
  };
}

function toPostItem(row: WritingRow): PostItem {
  const stem = `writing/${row.slug}`;
  return {
    id: stem,
    stem,
    title: row.title!,
    date: row.date!,
    tags: row.tags ?? [],
    excerpt: row.excerpt!,
    body: row.bodyAst ?? EMPTY_BODY,
  };
}

export async function getAbout(db: Db): Promise<AboutItem | null> {
  const [row] = await db.select(publishedAbout).from(about).where(eq(about.id, SINGLETON_ID));
  return row?.data ? { ...row.data, body: row.bodyAst ?? EMPTY_BODY } : null;
}

export async function listWork(db: Db): Promise<WorkItem[]> {
  const rows = await db.select(publishedWork).from(work).where(isPublishedWork).orderBy(desc(work.year), asc(work.slug));
  return rows.map(toWorkItem);
}

export async function getWork(db: Db, slug: string): Promise<WorkItem | null> {
  const [row] = await db.select(publishedWork).from(work).where(and(isPublishedWork, eq(work.slug, slug)));
  return row ? toWorkItem(row) : null;
}

export async function listPosts(db: Db, opts: { limit?: number } = {}): Promise<PostItem[]> {
  const query = db.select(publishedPost).from(writing).where(isPublishedPost).orderBy(desc(writing.date), asc(writing.slug));
  const rows = opts.limit === undefined ? await query : await query.limit(opts.limit);
  return rows.map(toPostItem);
}

export async function getPost(db: Db, slug: string): Promise<PostItem | null> {
  const [row] = await db.select(publishedPost).from(writing).where(and(isPublishedPost, eq(writing.slug, slug)));
  return row ? toPostItem(row) : null;
}

/** Projects and posts without bodies, for the palette, terminal, error page and prev/next nav. */
export async function getContentIndex(db: Db): Promise<ContentIndexRows> {
  const [projects, posts] = await Promise.all([
    db
      .select({ slug: work.slug, title: work.title, year: work.year, role: work.role, stack: work.stack, summary: work.summary })
      .from(work)
      .where(isPublishedWork)
      .orderBy(desc(work.year), asc(work.slug)),
    db
      .select({ slug: writing.slug, title: writing.title, date: writing.date, excerpt: writing.excerpt, tags: writing.tags })
      .from(writing)
      .where(isPublishedPost)
      .orderBy(desc(writing.date), asc(writing.slug)),
  ]);
  return {
    projects: projects.map(({ slug, ...p }) => ({
      stem: `work/${slug}`,
      title: p.title!,
      year: p.year!,
      role: p.role!,
      stack: p.stack ?? [],
      summary: p.summary!,
    })),
    posts: posts.map(({ slug, ...p }) => ({
      stem: `writing/${slug}`,
      title: p.title!,
      date: p.date!,
      excerpt: p.excerpt!,
      tags: p.tags ?? [],
    })),
  };
}

export interface PublishDates {
  about: Date | null;
  resume: Date | null;
  work: { slug: string; publishedAt: Date | null }[];
  posts: { slug: string; publishedAt: Date | null }[];
}

/** When each public page's content was last published, for the sitemap. Newest work and posts first. */
export async function getPublishDates(db: Db): Promise<PublishDates> {
  const [[aboutRow], [resumeRow], projects, posts] = await Promise.all([
    db.select({ publishedAt: about.publishedAt }).from(about).where(eq(about.id, SINGLETON_ID)),
    db.select({ publishedAt: resume.publishedAt }).from(resume).where(eq(resume.id, SINGLETON_ID)),
    db.select({ slug: work.slug, publishedAt: work.publishedAt }).from(work).where(isPublishedWork).orderBy(desc(work.year), asc(work.slug)),
    db.select({ slug: writing.slug, publishedAt: writing.publishedAt }).from(writing).where(isPublishedPost).orderBy(desc(writing.date), asc(writing.slug)),
  ]);
  return { about: aboutRow?.publishedAt ?? null, resume: resumeRow?.publishedAt ?? null, work: projects, posts };
}

/**
 * The site settings; a missing or invalid row falls back to the default theme with no board.
 * A failed query rejects, so the API answers 500 (never cached) instead of a cacheable default;
 * pages still render with the default theme through useSiteSettings.
 */
export async function getSite(db: Db): Promise<SiteSettings> {
  const [row] = await db.select({ data: site.data }).from(site).where(eq(site.id, SINGLETON_ID));
  // A saved list may name a theme that the code no longer has: that one goes, not the whole row.
  const known = row?.data?.themes?.filter(isThemeId);
  const parsed = siteSchema.safeParse(row && { ...row.data, themes: known });
  if (!parsed.success) {
    console.error("[contentRepo] site settings missing or invalid, using defaults", parsed.error.issues);
    return DEFAULT_SITE;
  }
  const { theme, themes, board } = parsed.data;
  return { theme, themes: offeredThemes(themes, theme), board };
}

export async function getResume(db: Db): Promise<ResumeItem | null> {
  const [row] = await db.select({ data: resume.data }).from(resume).where(eq(resume.id, SINGLETON_ID));
  return row?.data ?? null;
}
