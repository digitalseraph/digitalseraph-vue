// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SINGLETON_ID, about, resume, site, work, writing } from "../../server/db/schema";
import type { Db } from "../../server/utils/db";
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
let dispose: () => Promise<void>;
beforeEach(async () => {
  ({ db, dispose } = await createTestDb());
});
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
    expect(await getSite(db)).toEqual({ theme: "living-type", board });
  });

  it("getSite falls back to default when the row is missing", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await getSite(db)).toEqual({ theme: "default", board: null });
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it("getSite falls back to default when theme is not a ThemeId", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const data = { theme: "neon", board: { name: "N", title: "T", status: "S" } } as never;
    await db.insert(site).values({ id: SINGLETON_ID, data });
    expect(await getSite(db)).toEqual({ theme: "default", board: null });
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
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
