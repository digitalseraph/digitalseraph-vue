// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { H3Event } from "h3";
import { useDb } from "../../server/utils/db";

const eventWith = (env?: Record<string, unknown>) =>
  ({ context: { cloudflare: env ? { env } : undefined } }) as unknown as H3Event;

describe("useDb", () => {
  it("throws a 500 when the DB binding is missing", () => {
    expect(() => useDb(eventWith())).toThrowError(expect.objectContaining({ statusCode: 500 }));
  });

  it("returns a client when the DB binding exists", () => {
    expect(useDb(eventWith({ DB: {} }))).toBeDefined();
  });
});
