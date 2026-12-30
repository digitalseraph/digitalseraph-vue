// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Database } from "@cloudflare/workers-types";
import { getTableColumns } from "drizzle-orm";
import { about, resume, site, work, writing } from "../../server/db/schema";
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
    await run(`UPDATE ${table} SET status = 'published' WHERE slug = 'a'`);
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

  // What no visitor sees: the draft, and the Markdown that `body_ast` is made from.
  const HIDDEN = ["id", "slug", "draft", "draft_updated_at", "body_md"];
  const PUBLISHED = Object.entries({ about, resume, site, work, writing }).flatMap(([table, columns]) =>
    Object.values(getTableColumns(columns)).filter(({ name }) => !HIDDEN.includes(name)).map(({ name }) => [table, name] as const),
  );
  it.each(PUBLISHED)("changes with %s.%s", async (table, column) => {
    await run(`INSERT INTO ${table} ${table in { work, writing } ? "(slug) VALUES ('a')" : "(id) VALUES (1)"}`);
    expect(await changes(`UPDATE ${table} SET ${column} = '1'`)).toBe(true);
  });

  it("changes with an import over an existing row", async () => {
    await run("INSERT INTO site (id, data) VALUES (1, '{}')");
    expect(await changes("INSERT INTO site (id, data) VALUES (1, '[]') ON CONFLICT (id) DO UPDATE SET data = excluded.data")).toBe(true);
  });

  it("stays when an item that was never published is created", async () => {
    expect(await changes("INSERT INTO writing (slug, draft) VALUES ('new', '{}')")).toBe(false);
    expect(await changes("INSERT INTO about (id, draft) VALUES (1, '{}')")).toBe(false);
  });

  it("is forgotten when the database has none, as after a restore", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await getContentVersion(d1)).toBeDefined();
    await run("ALTER TABLE content_version RENAME TO gone");
    expect(await getContentVersion(d1)).toBeUndefined();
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
