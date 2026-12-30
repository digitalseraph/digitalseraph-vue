// @vitest-environment node
import { THEME_IDS } from "../../shared/themeIds";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Database } from "@cloudflare/workers-types";
import { SINGLETON_ID, about, resume, site, work, writing } from "../../server/db/schema";
import { createDb, type Db } from "../../server/utils/db";
import {
  getAbout,
  getContentIndex,
  getPost,
  getResume,
  getSite,
  getWork,
  listPosts,
  listWork,
} from "../../server/utils/contentRepo";
import type { MinimarkBody } from "../../shared/types/content";
import { createTestDb } from "./testDb";

const body: MinimarkBody = { type: "minimark", value: [["p", {}, "Hi"]] };
const post = (title: string, date: string) => ({ title, date, tags: ["t"], excerpt: "e" });

let db: Db;
let d1: D1Database;
let dispose: () => Promise<void>;
beforeEach(async () => {
  ({ db, d1, dispose } = await createTestDb());
});

/** A db over the same D1 that records every SQL string it prepares. */
function recordingDb(sqls: string[]): Db {
  return createDb(
    new Proxy(d1, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (prop === "prepare") {
          return (sql: string) => {
            sqls.push(sql);
            return value.call(target, sql);
          };
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    }),
  );
}
afterEach(() => dispose());

async function seedPosts() {
  await db.insert(writing).values([
    { slug: "a", status: "published", ...post("A", "2026-01-01"), bodyMd: "Hi", bodyAst: body },
    { slug: "b", draft: { data: post("B draft", "2026-03-01") }, draftUpdatedAt: new Date() },
    {
      slug: "c",
      status: "published",
      ...post("C published", "2026-02-01"),
      bodyAst: body,
      draft: { data: post("C draft", "2026-02-01") },
      draftUpdatedAt: new Date(),
    },
  ]);
}

const workRow = (slug: string, year: number) => ({
  slug,
  status: "published" as const,
  title: slug.toUpperCase(),
  year,
  role: "Lead",
  stack: ["Vue"],
  featured: false,
  summary: "s",
  bodyAst: body,
});

describe("contentRepo", () => {
  it("listPosts never returns a draft", async () => {
    await seedPosts();
    const posts = await listPosts(db);
    expect(posts.map((p) => p.title)).toEqual(["C published", "A"]);
    expect(await listPosts(db, { limit: 1 })).toHaveLength(1);
  });

  it("getPost returns null for a draft slug", async () => {
    await seedPosts();
    expect(await getPost(db, "b")).toBeNull();
    expect(await getPost(db, "missing")).toBeNull();
    expect((await getPost(db, "a"))?.body).toEqual(body);
  });

  it("listWork orders by year desc", async () => {
    await db.insert(work).values([workRow("old", 2019), workRow("new", 2024), workRow("mid", 2021)]);
    await db.insert(work).values({ slug: "draft", draft: { data: { ...workRow("draft", 2030), featured: false } } });
    expect((await listWork(db)).map((w) => w.year)).toEqual([2024, 2021, 2019]);
  });

  it("items carry id and stem as work/<slug>", async () => {
    await db.insert(work).values(workRow("jump", 2021));
    const item = await getWork(db, "jump");
    expect(item).toMatchObject({ id: "work/jump", stem: "work/jump", title: "JUMP", body });
    expect(item?.cover).toBeUndefined();
    expect(await getWork(db, "nope")).toBeNull();
    expect((await getPost(db, "nope"))).toBeNull();
  });

  it("getContentIndex has no body fields", async () => {
    await seedPosts();
    await db.insert(work).values(workRow("jump", 2021));
    const index = await getContentIndex(db);
    expect(index.projects).toEqual([
      { stem: "work/jump", title: "JUMP", year: 2021, role: "Lead", stack: ["Vue"], summary: "s" },
    ]);
    expect(index.posts.map((p) => p.stem)).toEqual(["writing/c", "writing/a"]);
    expect(JSON.stringify(index)).not.toContain("minimark");
  });

  it("getSite returns the stored settings", async () => {
    const board = { name: "N", title: "T", status: "S" };
    await db.insert(site).values({ id: SINGLETON_ID, data: { theme: "living-type", board } });
    expect(await getSite(db)).toEqual({ theme: "living-type", themes: [...THEME_IDS], board });
  });

  it("getSite offers the chosen themes and always the site's own, in the usual order", async () => {
    const board = { name: "N", title: "T", status: "S" };
    await db.insert(site).values({ id: SINGLETON_ID, data: { theme: "living-type", themes: ["reading", "portrait"], board } });
    expect((await getSite(db)).themes).toEqual(["living-type", "portrait", "reading"]);
    await db.update(site).set({ data: { theme: "query", themes: [], board } });
    expect((await getSite(db)).themes).toEqual(["query"]);
  });

  it("getSite leaves out a saved theme that no longer exists, and keeps the rest", async () => {
    const board = { name: "N", title: "T", status: "S" };
    await db.insert(site).values({ id: SINGLETON_ID, data: { theme: "living-type", themes: ["neon", "portrait"], board } as never });
    expect(await getSite(db)).toEqual({ theme: "living-type", themes: ["living-type", "portrait"], board });
  });

  it("getSite falls back to default when the row is missing", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await getSite(db)).toEqual({ theme: "default", themes: [...THEME_IDS], board: null });
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it("getSite falls back to default when theme is not a ThemeId", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const data = { theme: "neon", board: { name: "N", title: "T", status: "S" } } as never;
    await db.insert(site).values({ id: SINGLETON_ID, data });
    expect(await getSite(db)).toEqual({ theme: "default", themes: [...THEME_IDS], board: null });
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  // Only a direct edit in D1 can store one: publish and the import both refuse it.
  it("getSite falls back to default when a board line is blank", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const data = { theme: "living-type" as const, board: { name: "N", title: "T", status: " " } };
    await db.insert(site).values({ id: SINGLETON_ID, data });
    expect(await getSite(db)).toEqual({ theme: "default", themes: [...THEME_IDS], board: null });
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it("public reads never load draft columns", async () => {
    await seedPosts();
    const pending = { draft: { data: { ...workRow("jump", 2021), featured: false } }, draftUpdatedAt: new Date() };
    await db.insert(work).values({ ...workRow("jump", 2021), bodyMd: "secret", ...pending });
    await db.insert(about).values({
      id: SINGLETON_ID,
      data: { title: "About", summary: "s" },
      bodyMd: "secret",
      bodyAst: body,
      draft: { data: { title: "Draft about", summary: "d" } },
      draftUpdatedAt: new Date(),
    });
    const sqls: string[] = [];
    const rdb = recordingDb(sqls);
    const items = [
      await getAbout(rdb),
      ...(await listWork(rdb)),
      await getWork(rdb, "jump"),
      ...(await listPosts(rdb)),
      await getPost(rdb, "c"),
    ];
    for (const item of items) {
      expect(item).not.toBeNull();
      for (const key of ["draft", "draftUpdatedAt", "bodyMd"]) expect(item).not.toHaveProperty(key);
    }
    expect(sqls).toHaveLength(5);
    for (const sql of sqls) expect(sql).not.toMatch(/"(draft|draft_updated_at|body_md)"/);
  });

  // A D1 failure must reach the API as a 500 (never cached), not a 200 with the default theme.
  it("getSite rejects when the query fails", async () => {
    await d1.exec("DROP TABLE site");
    await expect(getSite(db)).rejects.toThrow();
  });

  it("getAbout and getResume read published data only", async () => {
    expect(await getAbout(db)).toBeNull();
    expect(await getResume(db)).toBeNull();
    await db.insert(about).values({ id: SINGLETON_ID, data: { title: "About", summary: "s" }, bodyAst: body });
    expect(await getAbout(db)).toEqual({ title: "About", summary: "s", body });
    const draftOnly = { header: {} } as never;
    await db.insert(resume).values({ id: SINGLETON_ID, draft: { data: draftOnly } });
    expect(await getResume(db)).toBeNull();
  });
});
