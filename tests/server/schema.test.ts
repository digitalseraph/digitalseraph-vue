// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { writing } from "../../server/db/schema";
import { createTestDb } from "./testDb";

let dispose: (() => Promise<void>) | undefined;
afterEach(async () => {
  await dispose?.();
  dispose = undefined;
});

describe("content schema", () => {
  it("creates the five content tables", async () => {
    const t = await createTestDb();
    dispose = t.dispose;
    const { results } = await t.d1
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all<{ name: string }>();
    const names = results.map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining(["about", "site", "resume", "work", "writing"]));
    expect(names.some((n) => n.startsWith("_content_"))).toBe(false);
  });

  it("stores and reads a draft-only writing row", async () => {
    const t = await createTestDb();
    dispose = t.dispose;
    const draftUpdatedAt = new Date("2026-01-02T03:04:05.000Z");
    await t.db.insert(writing).values({
      slug: "x",
      draft: { data: { title: "Draft title", date: "2026-01-01", tags: ["a"], excerpt: "e" } as never },
      draftUpdatedAt,
    });
    const [row] = await t.db.select().from(writing).where(eq(writing.slug, "x"));
    expect(row.status).toBe("draft");
    expect(row.title).toBeNull();
    expect(row.draft?.data.title).toBe("Draft title");
    expect(row.draftUpdatedAt).toEqual(draftUpdatedAt);
  });
});
