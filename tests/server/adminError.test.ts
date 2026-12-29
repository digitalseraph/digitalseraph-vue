// @vitest-environment node
import { createError } from "h3";
import { describe, expect, it, vi } from "vitest";
import adminError from "../../server/errorHandlers/admin";
import { adminEvent } from "./adminEvent";

// What Nitro's default handler returns for a 404: it replaces the cache-control the guard set.
const defaultHandler = vi.fn(() => ({
  status: 404,
  statusText: "Not Found",
  headers: { "content-type": "application/json", "cache-control": "no-cache" },
  body: { statusCode: 404 },
}));

async function handle(path: string, accept: string) {
  const { event, res } = adminEvent(path, { headers: { accept } });
  await adminError(createError({ statusCode: 404 }), event, { defaultHandler } as never);
  return { event, res };
}

describe("admin error handler", () => {
  it.each([
    ["/api/admin/nope", "application/json"],
    ["/api/Admin/nope", "text/html"],
    ["/admin/nope", "application/json"],
  ])("answers %s (%s) as JSON with the admin headers", async (path, accept) => {
    const { event, res } = await handle(path, accept);
    expect(event.handled).toBe(true);
    expect(res.statusCode).toBe(404);
    expect(res.getHeader("content-type")).toBe("application/json");
    expect(res.getHeader("cache-control")).toBe("private, no-store");
    expect(res.getHeader("x-robots-tag")).toBe("noindex, nofollow");
    expect(res.getHeader("cross-origin-opener-policy")).toBe("same-origin");
  });

  it.each([
    ["/admin/nope", "text/html,application/xhtml+xml"],
    ["/api/content/nope", "application/json"],
  ])("leaves %s (%s) to the next handler", async (path, accept) => {
    const { event, res } = await handle(path, accept);
    expect(event.handled).toBe(false);
    expect(res.getHeaderNames()).toEqual([]);
  });
});
