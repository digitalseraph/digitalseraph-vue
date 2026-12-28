import { and, eq, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { SINGLETON_ID, about, resume, site, work, writing, type Draft } from "../db/schema";
import { aboutSchema, resumeSchema, siteSchema, workSchema, writingSchema } from "../../shared/schemas";
import type { ContentRef } from "../../shared/types/content";
import type { Db } from "./db";
import { MarkdownError, markdownIssue, renderMarkdown } from "./markdown";

export type PublishResult =
  | { ok: true; publishedAt: Date }
  | { ok: false; reason: "not-found" | "no-draft" | "conflict" }
  | { ok: false; reason: "invalid"; issues: z.core.$ZodIssue[] };

type ContentTable = typeof about | typeof site | typeof resume | typeof work | typeof writing;

/** How one content type maps a validated draft onto its published columns. */
export type Target = {
  table: ContentTable;
  key: SQL;
  schema: z.ZodType;
  hasBody: boolean;
  columns(data: unknown): Record<string, unknown>;
};

const target = <T>(t: Omit<Target, "schema" | "columns"> & { schema: z.ZodType<T>; columns(data: T): object }) =>
  t as unknown as Target;

const asData = (data: unknown) => ({ data });

export function targetFor(ref: ContentRef): Target {
  switch (ref.type) {
    case "about":
      return target({ table: about, key: eq(about.id, SINGLETON_ID), schema: aboutSchema, hasBody: true, columns: asData });
    case "site":
      return target({ table: site, key: eq(site.id, SINGLETON_ID), schema: siteSchema, hasBody: false, columns: asData });
    case "resume":
      return target({ table: resume, key: eq(resume.id, SINGLETON_ID), schema: resumeSchema, hasBody: false, columns: asData });
    case "work":
      return target({
        table: work,
        key: eq(work.slug, ref.slug),
        schema: workSchema,
        hasBody: true,
        // Optional fields become NULL so a field removed in the draft is removed on publish.
        columns: (d) => ({ status: "published", ...d, cover: d.cover ?? null, links: d.links ?? null }),
      });
    case "writing":
      return target({
        table: writing,
        key: eq(writing.slug, ref.slug),
        schema: writingSchema,
        hasBody: true,
        columns: (d) => ({ status: "published", ...d }),
      });
  }
}

type DraftRow = { draft: Draft<unknown> | null; draftUpdatedAt: Date | null; bodyMd: string | null };

async function readDraft(db: Db, t: Target): Promise<DraftRow | undefined> {
  const { table } = t;
  const [row] = await db
    .select({
      draft: table.draft,
      draftUpdatedAt: table.draftUpdatedAt,
      bodyMd: "bodyMd" in table ? table.bodyMd : sql<null>`NULL`,
    })
    .from(table as typeof about)
    .where(t.key);
  return row as DraftRow | undefined;
}

/**
 * Validates and renders the draft, then moves it into the published columns in one UPDATE.
 * The UPDATE only matches if `draft_updated_at` is unchanged since the read, so a save that
 * lands in between is never silently published or lost.
 * When `base` is given it is the stamp the editor last saw: any other stamp is a conflict, so a
 * draft saved elsewhere is not published unseen. Comparing right after the read is enough, since
 * the UPDATE is guarded by the stamp it read.
 */
export async function publish(
  db: Db,
  ref: ContentRef,
  now: Date = new Date(),
  base?: number | null,
): Promise<PublishResult> {
  const t = targetFor(ref);
  const row = await readDraft(db, t);
  if (!row) return { ok: false, reason: "not-found" };
  if (!row.draft) return { ok: false, reason: "no-draft" };
  if (base !== undefined && (row.draftUpdatedAt?.getTime() ?? null) !== base) return { ok: false, reason: "conflict" };

  const parsed = t.schema.safeParse(row.draft.data);
  if (!parsed.success) return { ok: false, reason: "invalid", issues: parsed.error.issues };

  const rendered = await renderBodyOrIssue(t, row);
  if (!rendered.ok) return { ok: false, reason: "invalid", issues: rendered.issues };
  const body = rendered.body;
  const { table } = t;
  // A null stamp cannot tell two publishes of the same read apart, so also require the draft to still exist.
  const unchanged = row.draftUpdatedAt
    ? eq(table.draftUpdatedAt, row.draftUpdatedAt)
    : and(isNull(table.draftUpdatedAt), isNotNull(table.draft));
  const updated = await db
    .update(table as typeof about)
    .set({ ...t.columns(parsed.data), ...body, draft: null, draftUpdatedAt: null, publishedAt: now })
    .where(and(t.key, unchanged))
    .returning({ publishedAt: table.publishedAt });

  return updated.length ? { ok: true, publishedAt: now } : { ok: false, reason: "conflict" };
}

/** The columns for a rendered body, or the issue when the Markdown cannot be rendered. */
async function renderBodyOrIssue(
  t: Target,
  row: DraftRow,
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; issues: z.core.$ZodIssue[] }> {
  if (!t.hasBody) return { ok: true, body: {} };
  const bodyMd = row.draft?.bodyMd ?? row.bodyMd ?? "";
  try {
    return { ok: true, body: { bodyMd, bodyAst: await renderMarkdown(bodyMd) } };
  } catch (error) {
    if (error instanceof MarkdownError) return { ok: false, issues: [markdownIssue(error)] };
    throw error;
  }
}
