import { test, expect } from "@playwright/test";
import { readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";

// @nuxt/content ships each collection as a public base64(gzip(JSON array of SQL)) file,
// so a draft left in the collection is readable by anyone. On the Cloudflare presets it
// also writes the same dump as dump.<collection>.sql, the D1 seed, in the public output.
const DUMPS = ["/__nuxt_content/writing/sql_dump.txt", "/dump.writing.sql"];
const draftStems = readdirSync("content/writing/_drafts")
  .filter((f) => f.endsWith(".md"))
  .map((f) => f.replace(/\.md$/, ""));

for (const dump of DUMPS) {
  test(`the built writing dump ${dump} contains no draft`, async ({ request }) => {
    expect(draftStems.length).toBeGreaterThan(0);
    const res = await request.get(dump);
    expect(res.ok()).toBe(true);
    const sql = (JSON.parse(gunzipSync(Buffer.from(await res.text(), "base64")).toString()) as string[]).join("\n");
    expect(sql).not.toContain("INSERT INTO _content_writing");
    for (const stem of draftStems) expect(sql).not.toContain(stem);
  });
}
