// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";
import { eq } from "drizzle-orm";
import { SINGLETON_ID, about, site, work, writing } from "../../server/db/schema";
import { createDb, type Db } from "../../server/utils/db";
import { listPosts } from "../../server/utils/contentRepo";
import { publish } from "../../server/utils/publish";
import { createTestDb } from "./testDb";

const now = new Date("2026-12-28T12:00:00.000Z");
const edited = new Date("2026-12-27T00:00:00.000Z");
const postData = { title: "Hello", date: "2026-12-01", tags: ["a"], excerpt: "e" };

let db: Db;
let d1: D1Database;
let dispose: () => Promise<void>;
beforeEach(async () => {
  ({ db, d1, dispose } = await createTestDb());
});
afterEach(() => dispose());

const readPost = async (slug: string) => (await db.select().from(writing).where(eq(writing.slug, slug)))[0];

/** A db whose UPDATE statements first run `before`, as if another editor saved in between. */
function dbWithUpdateRace(before: () => Promise<unknown>): Db {
  const RUNNERS = ["all", "run", "raw", "first"];
  const wrapStmt = (stmt: D1PreparedStatement): D1PreparedStatement =>
    new Proxy(stmt, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (prop === "bind") return (...args: unknown[]) => wrapStmt(value.apply(target, args));
        if (typeof prop === "string" && RUNNERS.includes(prop)) {
          return async (...args: unknown[]) => {
            await before();
            return value.apply(target, args);
          };
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  const raced = new Proxy(d1, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === "prepare") {
        return (sql: string) => {
          const stmt = value.call(target, sql);
          return /^\s*update/i.test(sql) ? wrapStmt(stmt) : stmt;
        };
      }
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return createDb(raced);
}

describe("publish", () => {
  it("publishes a valid draft and clears it", async () => {
    await db.insert(writing).values({
      slug: "hello",
      draft: { data: postData, bodyMd: "## Intro\n\nBody" },
      draftUpdatedAt: edited,
    });
    const result = await publish(db, { type: "writing", slug: "hello" }, now);
    expect(result).toEqual({ ok: true, publishedAt: now });
    const row = await readPost("hello");
    expect(row).toMatchObject({ status: "published", ...postData, bodyMd: "## Intro\n\nBody" });
    expect(row.draft).toBeNull();
    expect(row.draftUpdatedAt).toBeNull();
    expect(row.publishedAt).toEqual(now);
    expect(row.bodyAst?.type).toBe("minimark");
  });

  it("returns invalid with issues for a bad date and leaves the row unchanged", async () => {
    const draft = { data: { ...postData, date: "28/12/2026" }, bodyMd: "x" };
    await db.insert(writing).values({ slug: "bad", draft, draftUpdatedAt: edited });
    const result = await publish(db, { type: "writing", slug: "bad" }, now);
    expect(result.ok).toBe(false);
    if (result.ok || result.reason !== "invalid") throw new Error("expected invalid");
    expect(result.issues[0]?.path).toEqual(["date"]);
    const row = await readPost("bad");
    expect(row).toMatchObject({ status: "draft", draft, draftUpdatedAt: edited, publishedAt: null });
  });

  it("returns invalid for a javascript: link and leaves the project unpublished", async () => {
    const data = { title: "J", year: 2021, role: "r", stack: [], summary: "s", links: { live: "javascript:alert(1)" } };
    await db.insert(work).values({
      slug: "j",
      draft: { data, bodyMd: "Body" },
      draftUpdatedAt: edited,
    });
    const result = await publish(db, { type: "work", slug: "j" }, now);
    expect(result).toMatchObject({ ok: false, reason: "invalid", issues: [{ path: ["links", "live"] }] });
    const [row] = await db.select().from(work).where(eq(work.slug, "j"));
    expect(row).toMatchObject({ status: "draft", links: null });
  });

  it("returns invalid for a body that fails to render and publishes nothing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const draft = { data: postData, bodyMd: ">".repeat(101) + " too deep" };
    await db.insert(writing).values({ slug: "broken", draft, draftUpdatedAt: edited });
    const result = await publish(db, { type: "writing", slug: "broken" }, now);
    expect(result).toMatchObject({ ok: false, reason: "invalid", issues: [{ path: ["bodyMd"] }] });
    expect(await readPost("broken")).toMatchObject({ status: "draft", draft, draftUpdatedAt: edited, publishedAt: null });
  });

  it("stores bodyMd as typed while the rendered body shows its HTML as text", async () => {
    const bodyMd = '---\n<iframe src="https://evil.example"></iframe>  \n\n<div style="position:fixed">x</div>\t';
    await db.insert(writing).values({ slug: "typed", draft: { data: postData, bodyMd }, draftUpdatedAt: edited });
    await publish(db, { type: "writing", slug: "typed" }, now);
    const row = await readPost("typed");
    expect(row.bodyMd).toBe(bodyMd);
    expect(row.bodyAst?.value).toEqual([
      ["hr", {}],
      ["p", {}, expect.stringContaining('<iframe src="https://evil.example"></iframe>')],
      ["p", {}, expect.stringContaining('<div style="position:fixed">x</div>')],
    ]);
  });

  it("returns no-draft", async () => {
    await db.insert(writing).values({ slug: "done", status: "published", ...postData });
    expect(await publish(db, { type: "writing", slug: "done" })).toEqual({ ok: false, reason: "no-draft" });
  });

  it("returns conflict when base is not the draft's stamp, and publishes nothing", async () => {
    await db.insert(writing).values({ slug: "stale", draft: { data: postData }, draftUpdatedAt: edited });
    const ref = { type: "writing", slug: "stale" } as const;
    expect(await publish(db, ref, now, edited.getTime() - 1)).toEqual({ ok: false, reason: "conflict" });
    expect(await publish(db, ref, now, null)).toEqual({ ok: false, reason: "conflict" });
    expect((await readPost("stale")).status).toBe("draft");
    expect(await publish(db, ref, now, edited.getTime())).toEqual({ ok: true, publishedAt: now });
  });

  it("matches a null base against a draft with no stamp, and no-draft wins over base", async () => {
    await db.insert(writing).values({ slug: "nostamp", draft: { data: postData } });
    const ref = { type: "writing", slug: "nostamp" } as const;
    expect(await publish(db, ref, now, null)).toEqual({ ok: true, publishedAt: now });
    expect(await publish(db, ref, now, 123)).toEqual({ ok: false, reason: "no-draft" });
  });

  it("returns not-found", async () => {
    expect(await publish(db, { type: "work", slug: "ghost" })).toEqual({ ok: false, reason: "not-found" });
    expect(await publish(db, { type: "site" })).toEqual({ ok: false, reason: "not-found" });
  });

  it("returns conflict when draft_updated_at changed after the read", async () => {
    await db.insert(writing).values({ slug: "race", draft: { data: postData }, draftUpdatedAt: edited });
    const raced = dbWithUpdateRace(() =>
      d1.prepare("UPDATE writing SET draft_updated_at = ? WHERE slug = 'race'").bind(now.getTime()).run(),
    );
    expect(await publish(raced, { type: "writing", slug: "race" }, now)).toEqual({ ok: false, reason: "conflict" });
    expect((await readPost("race")).status).toBe("draft");
  });

  it("a second publish of the same read is a conflict when draft_updated_at was null", async () => {
    await db.insert(writing).values({ slug: "twice", draft: { data: postData } });
    const ref = { type: "writing", slug: "twice" } as const;
    const raced = dbWithUpdateRace(() => publish(db, ref, now));
    expect(await publish(raced, ref, new Date(now.getTime() + 1))).toEqual({ ok: false, reason: "conflict" });
    expect((await readPost("twice")).publishedAt).toEqual(now);
  });

  it("publishing a draft-only post makes it visible to listPosts", async () => {
    await db.insert(writing).values({ slug: "new", draft: { data: postData, bodyMd: "Hi" }, draftUpdatedAt: edited });
    expect(await listPosts(db)).toHaveLength(0);
    await publish(db, { type: "writing", slug: "new" }, now);
    expect((await listPosts(db)).map((p) => p.stem)).toEqual(["writing/new"]);
  });

  it("falls back to the published body when the draft has none", async () => {
    const data = { title: "J", year: 2021, role: "Lead", stack: ["Vue"], summary: "s" };
    await db.insert(work).values({
      slug: "j",
      status: "published",
      ...data,
      featured: false,
      bodyMd: "Old body",
      draft: { data: data as never },
      draftUpdatedAt: edited,
    });
    expect(await publish(db, { type: "work", slug: "j" }, now)).toMatchObject({ ok: true });
    const [row] = await db.select().from(work).where(eq(work.slug, "j"));
    expect(row?.bodyMd).toBe("Old body");
    expect(row?.featured).toBe(false);
    expect(JSON.stringify(row?.bodyAst)).toContain("Old body");
  });

  // The form leaves an emptied field out. An empty text is what an import can hold.
  it.each([["left out", {}], ["empty", { cover: "" }]])("takes the cover away when it is %s", async (_name, cover) => {
    const data = { title: "J", year: 2021, role: "Lead", stack: ["Vue"], summary: "s" };
    await db.insert(work).values({
      slug: "j",
      status: "published",
      ...data,
      cover: "/og/jump.svg",
      draft: { data: { ...data, ...cover } as never },
      draftUpdatedAt: edited,
    });
    expect(await publish(db, { type: "work", slug: "j" }, now)).toMatchObject({ ok: true });
    const [row] = await db.select().from(work).where(eq(work.slug, "j"));
    expect(row?.cover).toBeFalsy();
  });

  it("publishes singletons", async () => {
    const board = { name: "N", title: "T", status: "S" };
    await db.insert(site).values({ id: SINGLETON_ID, draft: { data: { theme: "default", board } }, draftUpdatedAt: edited });
    expect(await publish(db, { type: "site" }, now)).toMatchObject({ ok: true });
    const [siteRow] = await db.select().from(site);
    expect(siteRow).toMatchObject({ data: { theme: "default", board }, draft: null, publishedAt: now });

    await db.insert(about).values({
      id: SINGLETON_ID,
      draft: { data: { title: "About", summary: "s" }, bodyMd: "Me" },
      draftUpdatedAt: edited,
    });
    expect(await publish(db, { type: "about" }, now)).toMatchObject({ ok: true });
    const [aboutRow] = await db.select().from(about);
    expect(aboutRow).toMatchObject({ data: { title: "About", summary: "s" }, bodyMd: "Me", draft: null });
  });
});
