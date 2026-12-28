import { test, expect } from "@playwright/test";

// The draft posts in tests/e2e/fixtures/seed.sql: never published, so never public.
const DRAFTS = ["2026-02-04-second-post", "2026-03-12-first-post"];

for (const slug of DRAFTS) {
  test.describe(`draft ${slug}`, () => {
    test("its page is a 404", async ({ request }) => {
      expect((await request.get(`/writing/${slug}`)).status()).toBe(404);
    });

    for (const path of ["/writing", "/sitemap.xml", "/feed.xml", "/api/content/writing", "/api/content/refs"]) {
      test(`is absent from ${path}`, async ({ request }) => {
        const res = await request.get(path);
        expect(res.status()).toBe(200);
        expect(await res.text()).not.toContain(slug);
      });
    }
  });
}

// The file-based build published every collection row as a static SQL dump; none may ship any more.
for (const path of ["/__nuxt_content/writing/sql_dump.txt", "/dump.writing.sql"]) {
  test(`${path} is a 404`, async ({ request }) => {
    expect((await request.get(path)).status()).toBe(404);
  });
}
