// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { H3Event } from "h3";
import aboutHandler from "../../server/api/content/about.get";
import resumeHandler from "../../server/api/content/resume.get";
import { createTestDb } from "./testDb";

let d1: Awaited<ReturnType<typeof createTestDb>>["d1"];
let dispose: () => Promise<void>;
beforeEach(async () => {
  ({ d1, dispose } = await createTestDb());
});
afterEach(() => dispose());

describe.each([
  ["about", aboutHandler],
  ["resume", resumeHandler],
])("GET /api/content/%s", (_name, handler) => {
  it("is a 404 when the row is missing", async () => {
    const event = { context: { cloudflare: { env: { DB: d1 } } } } as unknown as H3Event;
    await expect(handler(event)).rejects.toMatchObject({ statusCode: 404 });
  });
});
