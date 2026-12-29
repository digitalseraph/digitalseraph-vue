// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import deleteItem from "../../server/api/admin/items/[...ref].delete";
import purgeRoute from "../../server/api/admin/purge.post";
import { writing } from "../../server/db/schema";
import { adminEvent } from "./adminEvent";
import { createTestDb } from "./testDb";

const purgeEnv = { CLOUDFLARE_ZONE_ID: "zone", CLOUDFLARE_PURGE_TOKEN: "token-value" };
const fetchStub = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchStub.mockReset();
  vi.stubGlobal("fetch", fetchStub);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function purgeEvent(env: Record<string, unknown>) {
  const { event } = adminEvent("/api/admin/purge", { method: "POST", env: env as never });
  const waitUntil = vi.fn();
  event.waitUntil = waitUntil;
  return { event, waitUntil };
}

describe("POST /api/admin/purge", () => {
  it("answers ok when the purge succeeds", async () => {
    fetchStub.mockResolvedValue(new Response(JSON.stringify({ success: true })));
    const { event } = purgeEvent(purgeEnv);
    expect(await purgeRoute(event)).toEqual({ purge: "ok" });
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it("answers not-configured without a request", async () => {
    const { event } = purgeEvent({});
    expect(await purgeRoute(event)).toEqual({ purge: "not-configured" });
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it("answers failed when Cloudflare refuses or the request throws", async () => {
    fetchStub.mockResolvedValueOnce(new Response(JSON.stringify({ success: false }), { status: 403 }));
    expect(await purgeRoute(purgeEvent(purgeEnv).event)).toEqual({ purge: "failed" });
    fetchStub.mockRejectedValueOnce(new Error("down"));
    expect(await purgeRoute(purgeEvent(purgeEnv).event)).toEqual({ purge: "failed" });
  });

  it("hands the purge promise to waitUntil and still awaits it", async () => {
    fetchStub.mockResolvedValue(new Response(JSON.stringify({ success: true })));
    const { event, waitUntil } = purgeEvent(purgeEnv);
    const out = await purgeRoute(event);
    expect(waitUntil).toHaveBeenCalledTimes(1);
    expect(waitUntil.mock.calls[0]![0]).toBeInstanceOf(Promise);
    expect(out).toEqual({ purge: "ok" });
  });

  it("works where there is no execution context", async () => {
    const { event } = adminEvent("/api/admin/purge", { method: "POST", env: {} as never });
    expect(event.waitUntil).toBeUndefined();
    expect(await purgeRoute(event)).toEqual({ purge: "not-configured" });
  });
});

describe("DELETE /api/admin/items/<ref> purge", () => {
  it("registers the purge of a published post with waitUntil", async () => {
    const { db, d1, dispose } = await createTestDb();
    try {
      await db.insert(writing).values({ slug: "gone", status: "published", title: "T", date: "2026-01-01", tags: [], excerpt: "e" });
      fetchStub.mockResolvedValue(new Response(JSON.stringify({ success: true })));
      const { event } = adminEvent("/api/admin/items/writing/gone", { method: "DELETE", env: { DB: d1, ...purgeEnv } as never });
      const waitUntil = vi.fn();
      event.waitUntil = waitUntil;
      event.context.params = { ref: "writing/gone" };
      expect(await deleteItem(event)).toEqual({ ok: true, purge: "ok" });
      expect(waitUntil).toHaveBeenCalledTimes(1);
    } finally {
      await dispose();
    }
  });
});
