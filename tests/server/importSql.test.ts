// @vitest-environment node
import { mkdtemp, mkdir, writeFile, cp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { D1Database } from "@cloudflare/workers-types";
import { readContentDir, toImportStatements, toImportSql } from "../../scripts/importSql";
import { writing, work } from "../../server/db/schema";
import { getPost, listPosts, listWork } from "../../server/utils/contentRepo";
import type { Db } from "../../server/utils/db";
import { createTestDb } from "./testDb";

const FIXTURES = "tests/fixtures/content";

let db: Db;
let d1: D1Database;
let dispose: () => Promise<void>;
beforeEach(async () => {
  ({ db, d1, dispose } = await createTestDb());
});
afterEach(() => dispose());

/** D1's `exec` treats each line as a statement, so run the statements one by one. */
async function run(sql: string[]) {
  for (const statement of sql) await d1.prepare(statement).run();
}

describe("import SQL", () => {
  it("imports the fixture dir into D1 and reads it back", async () => {
    await run(toImportStatements(await readContentDir(FIXTURES)));

    expect((await listWork(db)).map((w) => w.stem)).toEqual(["work/01-alpha"]);
    expect((await listPosts(db)).map((p) => p.stem)).toEqual(["writing/2026-01-01-hello"]);
    expect(await getPost(db, "2026-02-02-secret")).toBeNull();
    const [secret] = await db.select().from(writing).where(eq(writing.slug, "2026-02-02-secret"));
    expect(secret?.status).toBe("draft");
    expect(secret?.draft?.data.title).toBe("Secret");
  });

  it("is idempotent", async () => {
    const statements = toImportStatements(await readContentDir(FIXTURES));
    await run(statements);
    const first = [await db.select().from(work), await db.select().from(writing)];
    await run(statements);
    expect([await db.select().from(work), await db.select().from(writing)]).toEqual(first);
  });

  it("joins the statements into one script", async () => {
    const rows = await readContentDir(FIXTURES);
    expect(toImportSql(rows).trimEnd().split(";\n")).toHaveLength(toImportStatements(rows).length);
  });

  it("escapes quotes and keeps newlines", async () => {
    const summary = `It's "fine"\nreally`;
    const dir = await mkdtemp(join(tmpdir(), "import-"));
    try {
      await cp(FIXTURES, dir, { recursive: true });
      await writeFile(
        join(dir, "work/01-alpha.md"),
        `---\ntitle: Alpha\nyear: 2024\nrole: Engineer\nstack: []\nsummary: |-\n  It's "fine"\n  really\n---\n\nBody.\n`,
      );
      await run(toImportStatements(await readContentDir(dir)));
      const [row] = await listWork(db);
      expect(row?.summary).toBe(summary);
    } finally {
      await rm(dir, { recursive: true });
    }
  });

  it("rejects a NUL character", async () => {
    const rows = await readContentDir(FIXTURES);
    rows[0]!.values.title = "bad\0title";
    expect(() => toImportSql(rows)).toThrow(/NUL/);
  });

  it("normalizes CRLF files so no \\r is stored", async () => {
    const dir = await mkdtemp(join(tmpdir(), "import-"));
    try {
      await cp(FIXTURES, dir, { recursive: true });
      await writeFile(
        join(dir, "work/01-alpha.md"),
        "---\r\ntitle: Alpha\r\nyear: 2024\r\nrole: Engineer\r\nstack: []\r\nsummary: |-\r\n  line one\r\n  line two\r\n---\r\n\r\nFirst.\r\n\r\nSecond.\r\n",
      );
      await writeFile(join(dir, "site.yml"), "theme: default\r\nboard:\r\n  name: A\r\n  title: B\r\n  status: C\r\n");
      const rows = await readContentDir(dir);
      expect(JSON.stringify(rows)).not.toContain("\\r");
      expect(toImportSql(rows)).not.toContain("\r");
      const alpha = rows.find((r) => r.values.slug === "01-alpha");
      expect(alpha?.values.body_md).toBe("First.\n\nSecond.");
      expect(alpha?.values.summary).toBe("line one\nline two");
    } finally {
      await rm(dir, { recursive: true });
    }
  });

  it("refuses a project with a javascript: link", async () => {
    const dir = await mkdtemp(join(tmpdir(), "import-"));
    try {
      await cp(FIXTURES, dir, { recursive: true });
      await writeFile(
        join(dir, "work/01-alpha.md"),
        "---\ntitle: A\nyear: 2024\nrole: r\nstack: []\nsummary: s\nlinks:\n  repo: javascript:alert(1)\n---\n\nBody.\n",
      );
      await expect(readContentDir(dir)).rejects.toThrow(/work\/01-alpha\.md\n\s+- links\.repo: link must be/);
    } finally {
      await rm(dir, { recursive: true });
    }
  });

  it("refuses a post with a blank title, a draft too", async () => {
    const dir = await mkdtemp(join(tmpdir(), "import-"));
    try {
      await cp(FIXTURES, dir, { recursive: true });
      const blank = '---\ntitle: " "\ndate: "2026-03-03"\nexcerpt: e\n---\n\nBody.\n';
      await writeFile(join(dir, "writing/2026-03-03-blank.md"), blank);
      await writeFile(join(dir, "writing/_drafts/2026-03-04-blank.md"), blank);
      const error = await readContentDir(dir).catch((e: Error) => e);
      expect((error as Error).message).toContain("writing/2026-03-03-blank.md\n  - title: Must not be empty");
      expect((error as Error).message).toContain("writing/_drafts/2026-03-04-blank.md\n  - title: Must not be empty");
    } finally {
      await rm(dir, { recursive: true });
    }
  });

  it("names every invalid file", async () => {
    const dir = await mkdtemp(join(tmpdir(), "import-"));
    try {
      await cp(FIXTURES, dir, { recursive: true });
      await writeFile(join(dir, "work/01-alpha.md"), "---\ntitle: No year\n---\n\nBody.\n");
      await mkdir(join(dir, "writing"), { recursive: true });
      await writeFile(join(dir, "writing/2026-03-03-bad.md"), "---\ntitle: Bad\ndate: soon\nexcerpt: x\n---\n\nBody.\n");
      const error = await readContentDir(dir).catch((e: Error) => e);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain("work/01-alpha.md");
      expect((error as Error).message).toContain("writing/2026-03-03-bad.md");
    } finally {
      await rm(dir, { recursive: true });
    }
  });
});
