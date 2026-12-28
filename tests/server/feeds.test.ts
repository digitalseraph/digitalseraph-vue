// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { D1Database } from "@cloudflare/workers-types";
import type { H3Event } from "h3";
import { readContentDir, toImportStatements } from "../../scripts/importSql";
import feedHandler from "../../server/routes/feed.xml";
import sitemapHandler from "../../server/routes/sitemap.xml";
import { createTestDb } from "./testDb";

// The fixtures hold one published post, one draft post and one project.
const PUBLISHED = "2026-01-01-hello";
const DRAFT = "2026-02-02-secret";

let d1: D1Database;
let dispose: () => Promise<void>;
beforeEach(async () => {
  ({ d1, dispose } = await createTestDb());
  // D1's `exec` treats each line as a statement, so run them one by one.
  for (const statement of toImportStatements(await readContentDir("tests/fixtures/content"))) {
    await d1.prepare(statement).run();
  }
});
afterEach(() => dispose());

function event() {
  const headers: Record<string, string> = {};
  const e = {
    context: { cloudflare: { env: { DB: d1 } } },
    node: { res: { setHeader: (name: string, value: string) => (headers[name.toLowerCase()] = value) } },
  } as unknown as H3Event;
  return { e, headers };
}

describe("feeds", () => {
  it("feed.xml has no draft item", async () => {
    const { e, headers } = event();
    const xml = (await feedHandler(e)) as string;
    expect(headers["content-type"]).toBe("application/rss+xml; charset=utf-8");
    expect(xml).toContain(`<link>https://digitalseraph.com/writing/${PUBLISHED}</link>`);
    expect(xml).not.toContain(DRAFT);
    expect(xml.match(/<item>/g)).toHaveLength(1);
  });

  it("sitemap.xml lists published posts and every project", async () => {
    const { e, headers } = event();
    const xml = (await sitemapHandler(e)) as string;
    expect(headers["content-type"]).toBe("application/xml; charset=utf-8");
    expect(xml).toContain(`<loc>https://digitalseraph.com/writing/${PUBLISHED}</loc>`);
    expect(xml).toContain("<loc>https://digitalseraph.com/work/01-alpha</loc>");
    expect(xml).toContain("<loc>https://digitalseraph.com/about</loc>");
    expect(xml).not.toContain(DRAFT);
  });
});
