import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
// Studio's own serializer: what it writes back to the repo when a document is saved.
// Not in the package exports, so it is imported by path.
import { contentFromDocument } from "../../node_modules/nuxt-studio/dist/module/runtime/utils/document/generate.js";

// Studio edits the rows @nuxt/content ships in each collection's SQL dump. Checks the
// output of `pnpm build`; skipped until a build has run.
const dumpFile = resolve(process.cwd(), ".output/public/__nuxt_content/work/sql_dump.txt");

/** Loads a collection's dump (base64 gzip of a JSON array of SQL statements) into SQLite. */
function loadDump(file: string): DatabaseSync {
  const statements = JSON.parse(gunzipSync(Buffer.from(readFileSync(file, "utf8"), "base64")).toString()) as string[];
  const db = new DatabaseSync(":memory:");
  for (const sql of statements) db.exec(sql);
  return db;
}

/** A row as @nuxt/content's client returns it: JSON columns parsed. */
function toDocument(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      if (typeof value !== "string" || !/^[[{]/.test(value)) return [key, value];
      return [key, JSON.parse(value)];
    }),
  );
}

// Reads go inside `it`: vitest still runs a skipped describe's body to collect its tests.
describe.skipIf(!existsSync(dumpFile))("Studio saving a work file", () => {
  it("writes no description into the frontmatter", async () => {
    const row = loadDump(dumpFile).prepare("SELECT * FROM _content_work WHERE id = ?").get("work/work/01-jump.md");
    expect(row).toBeTruthy();
    const document = toDocument(row as Record<string, unknown>);
    const markdown = await contentFromDocument(document as unknown as Parameters<typeof contentFromDocument>[0]);
    const frontmatter = markdown?.split(/^---$/m)[1] ?? "";
    expect(frontmatter).toContain("title: Jump");
    expect(frontmatter).not.toMatch(/^\s*description:/m);
  });
});
