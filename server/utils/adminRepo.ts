import { and, eq, isNotNull, sql, type SQL } from "drizzle-orm";
import { SINGLETON_ID, work, writing, type Draft, type site } from "../db/schema";
import { toIssues } from "../../shared/issues";
import type {
  AdminListItem,
  AdminLists,
  EditableItem,
  Issue,
  SaveDraftInput,
  SaveDraftResult,
} from "../../shared/types/admin";
import type { ContentRef } from "../../shared/types/content";
import type { Db } from "./db";
import { targetFor, type Target } from "./publish";

// The draft side of the content tables. Every conditional write is one SQL statement:
// the condition sits in the WHERE and the affected rows say whether it held.

type ItemType = "work" | "writing";
type AnyDraft = Draft<Record<string, unknown>>;
type Row = Record<string, unknown> & { draft: AnyDraft | null; draftUpdatedAt: Date | null; publishedAt: Date | null };

const isSingleton = (ref: ContentRef): boolean => !("slug" in ref);
const ms = (d: Date | null): number | null => d?.getTime() ?? null;
const itemTable = (type: ItemType) => (type === "work" ? work : writing);

const isNeverPublished = (ref: ContentRef, row: Row): boolean =>
  isSingleton(ref) ? row.data == null : row.status !== "published";

/** Full row of one content item, whichever table it lives in. */
async function readRow(db: Db, t: Target): Promise<Row | undefined> {
  const [row] = await db.select().from(t.table as typeof writing).where(t.key);
  return row as Row | undefined;
}

/** Published values rebuilt from the columns; optional fields that are NULL are left out. */
function publishedData(ref: ContentRef, row: Row): Record<string, unknown> {
  switch (ref.type) {
    case "work": {
      const { title, year, role, stack, featured, summary, cover, links } = row;
      return {
        title, year, role, stack, featured, summary,
        ...(cover != null && { cover }),
        ...(links != null && { links }),
      };
    }
    case "writing": {
      const { title, date, tags, excerpt } = row;
      return { title, date, tags, excerpt };
    }
    default:
      return (row.data as Record<string, unknown> | null) ?? {};
  }
}

export async function getEditable(db: Db, ref: ContentRef): Promise<EditableItem | null> {
  const t = targetFor(ref);
  const row = await readRow(db, t);
  if (!row) return null;
  const neverPublished = isNeverPublished(ref, row);
  return {
    ref,
    status: neverPublished ? "draft" : "published",
    data: row.draft?.data ?? publishedData(ref, row),
    // A draft without a body keeps the published one, as publish does.
    bodyMd: t.hasBody ? (row.draft?.bodyMd ?? (row.bodyMd as string | null) ?? "") : null,
    hasDraft: row.draft != null,
    neverPublished,
    draftUpdatedAt: ms(row.draftUpdatedAt),
    publishedAt: ms(row.publishedAt),
  };
}

function listItem(row: Row, dateOf: (data: Record<string, unknown>) => unknown): AdminListItem {
  const slug = row.slug as string;
  const data = { ...row, ...row.draft?.data };
  const date = dateOf(data);
  // The first non-empty title wins: draft, then published, then the slug.
  const title = [row.draft?.data.title, row.title].find((t): t is string => typeof t === "string" && t !== "");
  return {
    slug,
    title: title ?? slug,
    status: row.status as AdminListItem["status"],
    hasDraft: row.draft != null,
    date: date == null ? null : String(date),
    draftUpdatedAt: ms(row.draftUpdatedAt),
    publishedAt: ms(row.publishedAt),
  };
}

/** Never-published first, then newest first; slug breaks ties so the order is stable. */
function byDateDesc(a: AdminListItem, b: AdminListItem): number {
  const draftFirst = Number(b.status === "draft") - Number(a.status === "draft");
  return draftFirst || (b.date ?? "").localeCompare(a.date ?? "") || a.slug.localeCompare(b.slug);
}

export async function listItems(db: Db): Promise<AdminLists> {
  const [workRows, writingRows] = await Promise.all([db.select().from(work), db.select().from(writing)]);
  return {
    work: (workRows as Row[]).map((r) => listItem(r, (d) => d.year)).sort(byDateDesc),
    writing: (writingRows as Row[]).map((r) => listItem(r, (d) => d.date)).sort(byDateDesc),
  };
}

function draftIssues(t: Target, data: unknown): Issue[] {
  const parsed = t.schema.safeParse(data);
  return parsed.success ? [] : toIssues(parsed.error.issues);
}

/**
 * Saves the draft if `draft_updated_at` still equals `base` and `published_at` still equals
 * `basePublishedAt`. `IS` matches NULL, so a first save (`base` null) works where `=` never would.
 * The published stamp catches a publish since the editor loaded: publishing resets
 * `draft_updated_at` to null, so `base` alone cannot tell. The new stamp is at least `base + 1`, so two saves in
 * one millisecond still differ and the second editor's stale `base` is caught.
 */
export async function saveDraft(
  db: Db,
  ref: ContentRef,
  input: SaveDraftInput,
  now: Date = new Date(),
): Promise<SaveDraftResult> {
  const t = targetFor(ref);
  const { base, basePublishedAt } = input;
  const stamp = new Date(Math.max(now.getTime(), (base ?? Number.NEGATIVE_INFINITY) + 1));
  const draft: AnyDraft = { data: input.data, bodyMd: input.bodyMd };
  const issues = draftIssues(t, input.data);
  const ok = { ok: true, draftUpdatedAt: stamp.getTime(), issues } as const;

  const updated = await db
    .update(t.table as typeof writing)
    .set({ draft: draft as never, draftUpdatedAt: stamp })
    .where(and(t.key, sql`${t.table.draftUpdatedAt} IS ${base}`, sql`${t.table.publishedAt} IS ${basePublishedAt}`))
    .returning({ stamp: t.table.draftUpdatedAt });
  if (updated.length) return ok;

  // Nothing matched: either the row is missing or its stamp moved on.
  if (await readRow(db, t)) return { ok: false, reason: "conflict" };
  if (!isSingleton(ref) || base !== null || basePublishedAt !== null) return { ok: false, reason: "not-found" };
  const inserted = await db
    .insert(t.table as typeof writing)
    .values({ id: SINGLETON_ID, draft, draftUpdatedAt: stamp } as never)
    .onConflictDoNothing()
    .returning({ stamp: t.table.draftUpdatedAt });
  return inserted.length ? ok : { ok: false, reason: "conflict" };
}

/** A row has published values to fall back to once it was published (posts) or has data (singletons). */
const hasPublished = (ref: ContentRef, t: Target): SQL =>
  "slug" in ref ? eq((t.table as typeof work).status, "published") : isNotNull((t.table as typeof site).data);

export async function discardDraft(
  db: Db,
  ref: ContentRef,
  base: number | null,
): Promise<"ok" | "not-found" | "never-published" | "conflict"> {
  const t = targetFor(ref);
  const cleared = await db
    .update(t.table as typeof writing)
    .set({ draft: null, draftUpdatedAt: null })
    .where(and(t.key, hasPublished(ref, t), sql`${t.table.draftUpdatedAt} IS ${base}`))
    .returning({ stamp: t.table.draftUpdatedAt });
  if (cleared.length) return "ok";

  // Nothing matched: say why.
  const row = await readRow(db, t);
  if (!row) return "not-found";
  return isNeverPublished(ref, row) ? "never-published" : "conflict";
}

const DEFAULT_DRAFTS = {
  writing: (title: string, today: string) => ({ title, date: today, tags: [], excerpt: "" }),
  work: (title: string, today: string) => ({
    title,
    year: Number(today.slice(0, 4)),
    role: "",
    stack: [],
    featured: false,
    summary: "",
  }),
};

/**
 * Inserts a never-published row holding only a starter draft; an existing slug is left alone. `today` is the author's
 * day as `YYYY-MM-DD`; without it the day in UTC counts.
 */
export async function createItem(
  db: Db,
  type: ItemType,
  slug: string,
  { title, today }: { title: string; today?: string | undefined },
  now: Date = new Date(),
): Promise<"ok" | "exists"> {
  const draft: AnyDraft = { data: DEFAULT_DRAFTS[type](title, today ?? now.toISOString().slice(0, 10)), bodyMd: "" };
  const inserted = await db
    .insert(itemTable(type))
    .values({ slug, status: "draft", draft, draftUpdatedAt: now } as never)
    .onConflictDoNothing()
    .returning({ slug: itemTable(type).slug });
  return inserted.length ? "ok" : "exists";
}

export async function deleteItem(
  db: Db,
  type: ItemType,
  slug: string,
): Promise<{ deleted: boolean; wasPublished: boolean }> {
  const table = itemTable(type);
  const removed = await db.delete(table).where(eq(table.slug, slug)).returning({ status: table.status });
  return { deleted: removed.length > 0, wasPublished: removed[0]?.status === "published" };
}
