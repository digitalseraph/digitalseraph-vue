// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { SINGLETON_ID, site, work, writing } from "../../server/db/schema";
import type { Db } from "../../server/utils/db";
import { createItem, deleteItem, discardDraft, getEditable, listItems, saveDraft } from "../../server/utils/adminRepo";
import { getPost, listPosts } from "../../server/utils/contentRepo";
import { publish } from "../../server/utils/publish";
import { createTestDb } from "./testDb";

const t0 = new Date("2026-12-28T12:00:00.000Z");
const postData = { title: "Hello", date: "2026-12-01", tags: ["a"], excerpt: "e" };
const postRef = { type: "writing", slug: "p" } as const;

let db: Db;
let dispose: () => Promise<void>;
beforeEach(async () => {
  ({ db, dispose } = await createTestDb());
});
afterEach(() => dispose());

const readPost = async (slug: string) => (await db.select().from(writing).where(eq(writing.slug, slug)))[0];

describe("listItems", () => {
  it("puts draft-only posts first and titles them from the draft", async () => {
    await db.insert(writing).values([
      { slug: "old", status: "published", ...postData, date: "2026-01-01", title: "Old" },
      { slug: "newer", status: "published", ...postData, date: "2026-06-01", title: "Newer" },
      { slug: "fresh", draft: { data: { ...postData, title: "Fresh draft" } }, draftUpdatedAt: t0 },
      { slug: "untitled", draft: { data: {} }, draftUpdatedAt: t0 },
    ]);
    await db.insert(work).values([
      { slug: "a", status: "published", title: "A", year: 2020 },
      { slug: "b", status: "published", title: "B", year: 2024 },
    ]);
    const lists = await listItems(db);
    expect(lists.writing.map((i) => i.slug).slice(0, 2).sort()).toEqual(["fresh", "untitled"]);
    expect(lists.writing.map((i) => i.slug).slice(2)).toEqual(["newer", "old"]);
    expect(lists.writing.find((i) => i.slug === "fresh")).toMatchObject({ title: "Fresh draft", hasDraft: true, status: "draft" });
    expect(lists.writing.find((i) => i.slug === "untitled")?.title).toBe("untitled");
    expect(lists.work.map((i) => [i.slug, i.date])).toEqual([["b", "2024"], ["a", "2020"]]);
  });
});

describe("listItems titles", () => {
  it("falls back to the published title when the draft title is empty", async () => {
    await db.insert(writing).values({
      slug: "p",
      status: "published",
      ...postData,
      draft: { data: { ...postData, title: "" } },
      draftUpdatedAt: t0,
    });
    expect((await listItems(db)).writing[0]?.title).toBe("Hello");
  });
});

describe("getEditable", () => {
  it("returns the draft over the published values", async () => {
    await db.insert(writing).values({
      slug: "p",
      status: "published",
      ...postData,
      bodyMd: "old",
      draft: { data: { ...postData, title: "Edited" }, bodyMd: "new" },
      draftUpdatedAt: t0,
    });
    expect(await getEditable(db, postRef)).toMatchObject({
      ref: postRef,
      status: "published",
      data: { title: "Edited" },
      bodyMd: "new",
      hasDraft: true,
      neverPublished: false,
      draftUpdatedAt: t0.getTime(),
    });
  });

  it("rebuilds published work data without null optional fields", async () => {
    await db.insert(work).values({
      slug: "w",
      status: "published",
      title: "W",
      year: 2022,
      role: "Lead",
      stack: ["Vue"],
      featured: true,
      summary: "s",
      bodyMd: "body",
    });
    const item = await getEditable(db, { type: "work", slug: "w" });
    expect(item?.data).toEqual({ title: "W", year: 2022, role: "Lead", stack: ["Vue"], featured: true, summary: "s" });
    expect(item?.data).not.toHaveProperty("cover");
    expect(item).toMatchObject({ bodyMd: "body", hasDraft: false });
  });

  it("returns null for a missing row", async () => {
    expect(await getEditable(db, { type: "site" })).toBeNull();
    expect(await getEditable(db, { type: "work", slug: "ghost" })).toBeNull();
  });
});

describe("saveDraft", () => {
  it("stores bodyMd byte for byte", async () => {
    await db.insert(writing).values({ slug: "p", status: "published", ...postData });
    const bodyMd = "# T\n\n\tcode  \n- x";
    const data = { tags: [], title: "Z", excerpt: "e", date: "2026-12-02" };
    const res = await saveDraft(db, postRef, { data, bodyMd, base: null, basePublishedAt: null }, t0);
    expect(res).toEqual({ ok: true, draftUpdatedAt: t0.getTime(), issues: [] });
    const row = await readPost("p");
    expect(row.draft?.bodyMd).toBe(bodyMd);
    expect(Object.keys(row.draft?.data ?? {})).toEqual(["tags", "title", "excerpt", "date"]);
  });

  it("with a stale base is a conflict and keeps the newer draft", async () => {
    await db.insert(writing).values({ slug: "p", draft: { data: postData }, draftUpdatedAt: t0 });
    const later = new Date(t0.getTime() + 5000);
    const stale = await saveDraft(db, postRef, { data: { title: "Mine" }, base: t0.getTime() - 1, basePublishedAt: null }, later);
    expect(stale).toEqual({ ok: false, reason: "conflict" });
    const nullBase = await saveDraft(db, postRef, { data: { title: "Mine" }, base: null, basePublishedAt: null }, later);
    expect(nullBase).toEqual({ ok: false, reason: "conflict" });
    expect((await readPost("p")).draft?.data).toEqual(postData);
  });

  it("from a tab opened before another tab's publish is a conflict", async () => {
    await db.insert(writing).values({ slug: "p", status: "published", ...postData, publishedAt: t0 });
    const loaded = { base: null, basePublishedAt: t0.getTime() };
    const later = new Date(t0.getTime() + 1000);
    const b = await saveDraft(db, postRef, { data: { ...postData, title: "From B" }, ...loaded }, later);
    expect(b).toMatchObject({ ok: true });
    await publish(db, postRef, later);
    const a = await saveDraft(db, postRef, { data: { ...postData, title: "From A" }, ...loaded }, later);
    expect(a).toEqual({ ok: false, reason: "conflict" });
    expect(await readPost("p")).toMatchObject({ title: "From B", draft: null, draftUpdatedAt: null });
  });

  it("right after your own publish works with base null and the new publishedAt", async () => {
    await db.insert(writing).values({ slug: "p", status: "published", ...postData, publishedAt: t0 });
    const later = new Date(t0.getTime() + 1000);
    await saveDraft(db, postRef, { data: postData, base: null, basePublishedAt: t0.getTime() }, later);
    await publish(db, postRef, later);
    const next = { data: { ...postData, title: "Again" }, base: null, basePublishedAt: later.getTime() };
    expect(await saveDraft(db, postRef, next, later)).toMatchObject({ ok: true });
  });

  it("matches a null base against a null draft_updated_at", async () => {
    await db.insert(writing).values({ slug: "p", status: "published", ...postData });
    expect(await saveDraft(db, postRef, { data: postData, base: null, basePublishedAt: null }, t0)).toMatchObject({ ok: true });
  });

  it("two saves in the same millisecond get increasing draft_updated_at", async () => {
    await db.insert(writing).values({ slug: "p", status: "published", ...postData });
    const first = await saveDraft(db, postRef, { data: postData, base: null, basePublishedAt: null }, t0);
    if (!first.ok) throw new Error("expected ok");
    const second = await saveDraft(db, postRef, { data: postData, base: first.draftUpdatedAt, basePublishedAt: null }, t0);
    if (!second.ok) throw new Error("expected ok");
    expect(second.draftUpdatedAt).toBeGreaterThan(first.draftUpdatedAt);
    expect((await readPost("p")).draftUpdatedAt?.getTime()).toBe(second.draftUpdatedAt);
  });

  it("saves an invalid draft and returns its issues", async () => {
    await db.insert(writing).values({ slug: "p", status: "published", ...postData });
    const res = await saveDraft(db, postRef, { data: { ...postData, date: "2026-1-2" }, base: null, basePublishedAt: null }, t0);
    if (!res.ok) throw new Error("expected ok");
    expect(res.issues.map((i) => i.path)).toEqual([["date"]]);
    expect((await readPost("p")).draft?.data).toMatchObject({ date: "2026-1-2" });
  });

  it("saves an incomplete draft and lists everything that is missing", async () => {
    await createItem(db, "writing", "p", { title: "My post" }, t0);
    const data = { title: " ", date: "", tags: [""] };
    const res = await saveDraft(db, postRef, { data, base: t0.getTime(), basePublishedAt: null }, t0);
    expect(res).toMatchObject({
      ok: true,
      issues: [
        { path: ["title"], message: "Must not be empty" },
        { path: ["date"], message: "date must be YYYY-MM-DD" },
        { path: ["tags", 0], message: "Must not be empty" },
        { path: ["excerpt"], message: "Must not be empty" },
      ],
    });
    expect((await readPost("p")).draft?.data).toEqual(data);
  });

  it("inserts a missing singleton", async () => {
    const data = { theme: "default", board: { name: "N", title: "T", status: "S" } };
    expect(await saveDraft(db, { type: "site" }, { data, base: null, basePublishedAt: null }, t0)).toMatchObject({ ok: true, issues: [] });
    const [row] = await db.select().from(site);
    expect(row).toMatchObject({ id: SINGLETON_ID, data: null, draft: { data } });
    expect(await saveDraft(db, { type: "site" }, { data, base: 123, basePublishedAt: null }, t0)).toEqual({ ok: false, reason: "conflict" });
  });

  it("is not-found for a missing post or a missing singleton with a base", async () => {
    expect(await saveDraft(db, postRef, { data: postData, base: null, basePublishedAt: null }, t0)).toEqual({ ok: false, reason: "not-found" });
    expect(await saveDraft(db, { type: "resume" }, { data: {}, base: 5, basePublishedAt: null }, t0)).toEqual({ ok: false, reason: "not-found" });
  });
});

describe("discardDraft", () => {
  it("refuses a never-published post", async () => {
    await db.insert(writing).values({ slug: "p", draft: { data: postData }, draftUpdatedAt: t0 });
    expect(await discardDraft(db, postRef, t0.getTime())).toBe("never-published");
    expect((await readPost("p")).draft).not.toBeNull();
    expect(await discardDraft(db, { type: "writing", slug: "ghost" }, null)).toBe("not-found");
  });

  it("on a published post restores the published values", async () => {
    await db.insert(writing).values({
      slug: "p",
      status: "published",
      ...postData,
      bodyMd: "old",
      draft: { data: { ...postData, title: "Edited" }, bodyMd: "new" },
      draftUpdatedAt: t0,
    });
    expect(await discardDraft(db, postRef, t0.getTime())).toBe("ok");
    const item = await getEditable(db, postRef);
    expect(item).toMatchObject({ hasDraft: false, draftUpdatedAt: null, bodyMd: "old", data: postData });
  });
});

describe("discardDraft stamps", () => {
  it("with a stale base is a conflict and keeps the newer draft", async () => {
    await db.insert(writing).values({
      slug: "p",
      status: "published",
      ...postData,
      draft: { data: { ...postData, title: "Newer" } },
      draftUpdatedAt: t0,
    });
    expect(await discardDraft(db, postRef, t0.getTime() - 1)).toBe("conflict");
    expect(await discardDraft(db, postRef, null)).toBe("conflict");
    expect((await readPost("p")).draft?.data).toMatchObject({ title: "Newer" });
  });
});

describe("createItem", () => {
  it("makes an invisible draft", async () => {
    expect(await createItem(db, "writing", "p", { title: "My post" }, t0)).toBe("ok");
    expect(await listPosts(db)).toEqual([]);
    expect(await getPost(db, "p")).toBeNull();
    const row = await readPost("p");
    expect(row).toMatchObject({
      status: "draft",
      draft: { data: { title: "My post", date: "2026-12-28", tags: [], excerpt: "" }, bodyMd: "" },
      draftUpdatedAt: t0,
    });
    expect(await createItem(db, "work", "w", { title: "My work" }, t0)).toBe("ok");
    expect((await getEditable(db, { type: "work", slug: "w" }))?.data).toEqual({
      title: "My work",
      year: 2026,
      role: "",
      stack: [],
      featured: false,
      summary: "",
    });
  });

  // Seven in the evening of 31 December in New York.
  const newYearInUtc = new Date("2027-01-01T00:00:00.000Z");
  const dataOf = async (type: "work" | "writing") => (await getEditable(db, { type, slug: "x" }))?.data;

  it("dates an item by the author's day", async () => {
    const input = { title: "Late", today: "2026-12-31" };
    await createItem(db, "writing", "x", input, newYearInUtc);
    await createItem(db, "work", "x", input, newYearInUtc);
    expect(await dataOf("writing")).toMatchObject({ date: "2026-12-31" });
    expect(await dataOf("work")).toMatchObject({ year: 2026 });
  });

  it("goes by its own day without the author's", async () => {
    await createItem(db, "writing", "x", { title: "Late" }, newYearInUtc);
    await createItem(db, "work", "x", { title: "Late" }, newYearInUtc);
    expect(await dataOf("writing")).toMatchObject({ date: "2027-01-01" });
    expect(await dataOf("work")).toMatchObject({ year: 2027 });
  });

  it("on an existing slug is exists", async () => {
    await db.insert(writing).values({ slug: "p", status: "published", ...postData });
    expect(await createItem(db, "writing", "p", { title: "Other" }, t0)).toBe("exists");
    expect((await readPost("p")).title).toBe("Hello");
  });
});

describe("deleteItem", () => {
  it("reports wasPublished", async () => {
    await db.insert(writing).values([
      { slug: "pub", status: "published", ...postData },
      { slug: "dr", draft: { data: postData }, draftUpdatedAt: t0 },
    ]);
    expect(await deleteItem(db, "writing", "pub")).toEqual({ deleted: true, wasPublished: true });
    expect(await deleteItem(db, "writing", "dr")).toEqual({ deleted: true, wasPublished: false });
    expect(await deleteItem(db, "writing", "dr")).toEqual({ deleted: false, wasPublished: false });
  });
});
