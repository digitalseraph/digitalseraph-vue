// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writing } from "../../server/db/schema";
import publishRoute from "../../server/api/admin/publish/[...ref].post";
import { listPosts } from "../../server/utils/contentRepo";
import type { Db } from "../../server/utils/db";
import { adminEvent } from "./adminEvent";
import { createTestDb } from "./testDb";

const post = { title: "Hello", date: "2026-12-01", tags: ["a"], excerpt: "e" };
const purgeEnv = { CLOUDFLARE_ZONE_ID: "zone", CLOUDFLARE_PURGE_TOKEN: "token-value" };

let db: Db;
let env: Record<string, unknown>;
let dispose: () => Promise<void>;
const fetchStub = vi.fn<typeof fetch>();

beforeEach(async () => {
  let d1;
  ({ db, d1, dispose } = await createTestDb());
  env = { DB: d1 };
  fetchStub.mockReset();
  vi.stubGlobal("fetch", fetchStub);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await dispose();
});

async function callPublish(slug: string, body: unknown, waitUntil?: (promise: Promise<unknown>) => void) {
  const { event, res } = adminEvent(`/api/admin/publish/writing/${slug}`, { method: "POST", env: env as never });
  event.context.cloudflare = { env } as never;
  event.context.params = { ref: `writing/${slug}` };
  if (waitUntil) event.waitUntil = waitUntil;
  // h3 reads the body from the request stream, so hand it over as a ready-made body.
  (event as unknown as { _requestBody: string })._requestBody = JSON.stringify(body);
  const out = await publishRoute(event);
  return { out, status: res.statusCode };
}

const seed = (slug: string, data: unknown = post) =>
  db.insert(writing).values({ slug, draft: { data: data as never, bodyMd: "Hi" }, draftUpdatedAt: new Date(5000) });

describe("POST /api/admin/publish/<ref>", () => {
  it("publishes, then purges, and the post is in listPosts", async () => {
    env = { ...env, ...purgeEnv };
    fetchStub.mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
    await seed("hello");
    const { out, status } = await callPublish("hello", { base: 5000 });
    expect(status).toBe(200);
    expect(out).toMatchObject({ ok: true, purge: "ok" });
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(String(fetchStub.mock.calls[0]![0])).toContain("/zones/zone/purge_cache");
    expect((await listPosts(db)).map((p) => p.stem)).toEqual(["writing/hello"]);
  });

  it("registers the purge with waitUntil and still reports its result", async () => {
    env = { ...env, ...purgeEnv };
    fetchStub.mockResolvedValue(new Response(JSON.stringify({ success: true })));
    await seed("hello");
    const waitUntil = vi.fn();
    const { out } = await callPublish("hello", { base: 5000 }, waitUntil);
    expect(waitUntil).toHaveBeenCalledTimes(1);
    expect(waitUntil.mock.calls[0]![0]).toBeInstanceOf(Promise);
    expect(out).toMatchObject({ purge: "ok" });
  });

  it("reports purge not-configured without failing", async () => {
    await seed("hello");
    const { out, status } = await callPublish("hello", { base: 5000 });
    expect(status).toBe(200);
    expect(out).toMatchObject({ ok: true, purge: "not-configured" });
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it("reports purge failed without failing the publish", async () => {
    env = { ...env, ...purgeEnv };
    fetchStub.mockRejectedValue(new Error("network down"));
    await seed("hello");
    const { out, status } = await callPublish("hello", { base: 5000 });
    expect(status).toBe(200);
    expect(out).toMatchObject({ ok: true, purge: "failed" });
    expect((await listPosts(db)).length).toBe(1);
  });

  it("422 with issues for an invalid draft and no purge request", async () => {
    env = { ...env, ...purgeEnv };
    await seed("bad", { ...post, date: "28/12/2026" });
    const { out, status } = await callPublish("bad", { base: 5000 });
    expect(status).toBe(422);
    expect(out).toMatchObject({ issues: [{ path: ["date"] }] });
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it("422 at the title for a post with a blank one, and nothing is published", async () => {
    await seed("blank", { ...post, title: " " });
    const { out, status } = await callPublish("blank", { base: 5000 });
    expect(status).toBe(422);
    expect(out).toEqual({ issues: [{ path: ["title"], message: "Must not be empty" }] });
    expect(await listPosts(db)).toHaveLength(0);
  });

  it("422 on bodyMd for a body that fails to render, with no purge request", async () => {
    env = { ...env, ...purgeEnv };
    await db.insert(writing).values({
      slug: "broken",
      draft: { data: post, bodyMd: ">".repeat(101) + " too deep" },
      draftUpdatedAt: new Date(5000),
    });
    const { out, status } = await callPublish("broken", { base: 5000 });
    expect(status).toBe(422);
    expect(out).toMatchObject({ issues: [{ path: ["bodyMd"], message: expect.stringContaining("could not be rendered") }] });
    expect(JSON.stringify(out)).not.toMatch(/too deep|stack/);
    expect(fetchStub).not.toHaveBeenCalled();
    expect(await listPosts(db)).toHaveLength(0);
  });

  it("409 for a stale base, with no purge and nothing published", async () => {
    env = { ...env, ...purgeEnv };
    await seed("stale");
    const { status } = await callPublish("stale", { base: 4999 });
    expect(status).toBe(409);
    expect(fetchStub).not.toHaveBeenCalled();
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
