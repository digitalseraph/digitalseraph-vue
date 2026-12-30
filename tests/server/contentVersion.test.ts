// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Database } from "@cloudflare/workers-types";
import { getContentVersion, resetContentVersion } from "../../server/utils/contentVersion";
import { createTestDb } from "./testDb";

let d1: D1Database;
let dispose: () => Promise<void>;
beforeEach(async () => {
  ({ d1, dispose } = await createTestDb());
  resetContentVersion();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await dispose();
});

const run = (sql: string) => d1.prepare(sql).run();
/** Whether the statement gives the published content a new version. */
async function changes(sql: string): Promise<boolean> {
  const before = await getContentVersion(d1);
  await run(sql);
  return (await getContentVersion(d1)) !== before;
}

describe("the content version", () => {
  it("exists before anything is published", async () => {
    expect(await getContentVersion(d1)).toMatch(/^[0-9a-f]{16}$/);
  });

  it.each(["about", "resume", "site"])("changes with every write to the published %s", async (table) => {
    expect(await changes(`INSERT INTO ${table} (id, data) VALUES (1, '{}')`)).toBe(true);
    expect(await changes(`UPDATE ${table} SET data = '{"a":1}' WHERE id = 1`)).toBe(true);
    expect(await changes(`UPDATE ${table} SET published_at = 5 WHERE id = 1`)).toBe(true);
    expect(await changes(`DELETE FROM ${table} WHERE id = 1`)).toBe(true);
  });

  it.each(["work", "writing"])("changes with every write to the published %s", async (table) => {
    expect(await changes(`INSERT INTO ${table} (slug, status, title) VALUES ('a', 'published', 'A')`)).toBe(true);
    expect(await changes(`UPDATE ${table} SET title = 'B' WHERE slug = 'a'`)).toBe(true);
    expect(await changes(`UPDATE ${table} SET body_ast = '{}' WHERE slug = 'a'`)).toBe(true);
    expect(await changes(`UPDATE ${table} SET status = 'draft' WHERE slug = 'a'`)).toBe(true);
    expect(await changes(`DELETE FROM ${table} WHERE slug = 'a'`)).toBe(true);
  });

  it.each(["about", "resume", "site"])("stays when a draft of %s is saved", async (table) => {
    await run(`INSERT INTO ${table} (id, data) VALUES (1, '{}')`);
    expect(await changes(`UPDATE ${table} SET draft = '{}', draft_updated_at = 5 WHERE id = 1`)).toBe(false);
  });

  it.each(["work", "writing"])("stays when a draft of %s is saved", async (table) => {
    await run(`INSERT INTO ${table} (slug) VALUES ('a')`);
    expect(await changes(`UPDATE ${table} SET draft = '{}', draft_updated_at = 5 WHERE slug = 'a'`)).toBe(false);
  });

  it("is the last known one while the database does not answer, so stored pages are still served", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const down = { prepare: () => { throw new Error("D1 down"); } } as unknown as D1Database;
    expect(await getContentVersion(down)).toBeUndefined();
    const known = await getContentVersion(d1);
    expect(await getContentVersion(down)).toBe(known);
    expect(error).toHaveBeenCalledTimes(2);
  });
});
