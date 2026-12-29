// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import createRoute from "../../server/api/admin/items/[...ref].post";
import { listItems } from "../../server/utils/adminRepo";
import type { Db } from "../../server/utils/db";
import { adminEvent } from "./adminEvent";
import { createTestDb } from "./testDb";

let db: Db;
let env: Record<string, unknown>;
let dispose: () => Promise<void>;
beforeEach(async () => {
  let d1;
  ({ db, d1, dispose } = await createTestDb());
  env = { DB: d1 };
  // Seven in the evening of 31 December in New York.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T00:00:00.000Z") });
});
afterEach(async () => {
  vi.useRealTimers();
  await dispose();
});

async function create(type: "work" | "writing", body: unknown) {
  const { event, res } = adminEvent(`/api/admin/items/${type}/x`, { method: "POST", env: env as never });
  event.context.cloudflare = { env } as never;
  event.context.params = { ref: `${type}/x` };
  // h3 reads the body from the request stream, so hand it over as a ready-made body.
  (event as unknown as { _requestBody: string })._requestBody = JSON.stringify(body);
  const out = await createRoute(event);
  return { out, status: res.statusCode };
}

describe("POST /api/admin/items/<ref>", () => {
  it.each([
    ["writing", { date: "2026-12-31" }],
    ["work", { year: 2026 }],
  ] as const)("dates %s by the author's day", async (type, data) => {
    const { out, status } = await create(type, { title: "Late", today: "2026-12-31" });
    expect(status).toBe(201);
    expect(out).toMatchObject({ data: { title: "Late", ...data }, neverPublished: true });
    expect(out).not.toHaveProperty("today");
  });

  it.each([
    ["writing", { date: "2027-01-01" }],
    ["work", { year: 2027 }],
  ] as const)("dates %s by its own day without one", async (type, data) => {
    const { out, status } = await create(type, { title: "Late" });
    expect(status).toBe(201);
    expect(out).toMatchObject({ data });
  });

  it("refuses a day that does not exist, and creates nothing", async () => {
    const { out, status } = await create("writing", { title: "Late", today: "2026-02-30" });
    expect(status).toBe(400);
    expect(out).toEqual({ issues: [{ path: ["today"], message: expect.any(String) }] });
    expect(await listItems(db)).toEqual({ work: [], writing: [] });
  });
});
