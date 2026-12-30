// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writing } from "../../server/db/schema";
import publishRoute from "../../server/api/admin/publish/[...ref].post";
import { listPosts } from "../../server/utils/contentRepo";
import type { Db } from "../../server/utils/db";
import { adminEvent } from "./adminEvent";
import { createTestDb } from "./testDb";

const post = { title: "Hello", date: "2026-12-01", tags: ["a"], excerpt: "e" };

let db: Db;
let env: Record<string, unknown>;
let dispose: () => Promise<void>;

beforeEach(async () => {
  let d1;
  ({ db, d1, dispose } = await createTestDb());
  env = { DB: d1 };
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  await dispose();
});

async function callPublish(slug: string, body: unknown) {
  const { event, res } = adminEvent(`/api/admin/publish/writing/${slug}`, { method: "POST", env: env as never });
  event.context.cloudflare = { env } as never;
  event.context.params = { ref: `writing/${slug}` };
  // h3 reads the body from the request stream, so hand it over as a ready-made body.
  (event as unknown as { _requestBody: string })._requestBody = JSON.stringify(body);
  const out = await publishRoute(event);
  return { out, status: res.statusCode };
}

const seed = (slug: string, data: unknown = post) =>
  db.insert(writing).values({ slug, draft: { data: data as never, bodyMd: "Hi" }, draftUpdatedAt: new Date(5000) });

describe("POST /api/admin/publish/<ref>", () => {
  it("publishes, and the post is in listPosts", async () => {
    await seed("hello");
    const { out, status } = await callPublish("hello", { base: 5000 });
    expect(status).toBe(200);
    expect(out).toEqual({ ok: true, publishedAt: expect.any(Number) });
    expect((await listPosts(db)).map((p) => p.stem)).toEqual(["writing/hello"]);
  });




  it("422 with issues for an invalid draft", async () => {
    await seed("bad", { ...post, date: "28/12/2026" });
    const { out, status } = await callPublish("bad", { base: 5000 });
    expect(status).toBe(422);
    expect(out).toMatchObject({ issues: [{ path: ["date"] }] });
  });

  it("422 at the title for a post with a blank one, and nothing is published", async () => {
    await seed("blank", { ...post, title: " " });
    const { out, status } = await callPublish("blank", { base: 5000 });
    expect(status).toBe(422);
    expect(out).toEqual({ issues: [{ path: ["title"], message: "Must not be empty" }] });
    expect(await listPosts(db)).toHaveLength(0);
  });

  it("422 on bodyMd for a body that fails to render", async () => {
    await db.insert(writing).values({
      slug: "broken",
      draft: { data: post, bodyMd: ">".repeat(101) + " too deep" },
      draftUpdatedAt: new Date(5000),
    });
    const { out, status } = await callPublish("broken", { base: 5000 });
    expect(status).toBe(422);
    expect(out).toMatchObject({ issues: [{ path: ["bodyMd"], message: expect.stringContaining("could not be rendered") }] });
    expect(JSON.stringify(out)).not.toMatch(/too deep|stack/);
    expect(await listPosts(db)).toHaveLength(0);
  });

  it("409 for a stale base, and nothing published", async () => {
    await seed("stale");
    const { status } = await callPublish("stale", { base: 4999 });
    expect(status).toBe(409);
    expect(await listPosts(db)).toHaveLength(0);
  });

  it("400 with issues for a missing base", async () => {
    await seed("hello");
    const { out, status } = await callPublish("hello", {});
    expect(status).toBe(400);
    expect(out).toHaveProperty("issues");
  });

  it("404 for a missing post and 409 for no draft", async () => {
    await expect(callPublish("ghost", { base: null })).rejects.toMatchObject({ statusCode: 404 });
    await db.insert(writing).values({ slug: "done", status: "published", ...post });
    expect((await callPublish("done", { base: null })).status).toBe(409);
  });
});
