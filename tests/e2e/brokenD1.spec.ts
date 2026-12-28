import { test, expect } from "@playwright/test";

// broken-d1 project only: the Worker on a D1 whose work and site tables are gone, so every page's
// content index (and the work pages) and the site settings fail to load.

test("a page whose content index failed is not stored in the edge cache", async ({ request }) => {
  const first = await request.get("/about", { headers: { accept: "text/html" } });
  expect(first.status()).toBe(200);
  expect(first.headers()["cache-control"]).toBe("private, no-store");
  expect(first.headers()["x-edge-cache"]).toBeUndefined();

  const second = await request.get("/about", { headers: { accept: "text/html" } });
  expect(second.headers()["x-edge-cache"]).toBeUndefined();
});

for (const path of ["/work", "/work/01-jump"]) {
  test(`${path} is a 500, not a 404 or an empty page, when its read fails`, async ({ request }) => {
    const res = await request.get(path, { headers: { accept: "text/html" } });
    expect(res.status()).toBe(500);
    expect(res.headers()["x-edge-cache"]).toBeUndefined();
  });
}

// The seed's site theme is departures-board; a failed site read must not cache the default theme.
test("a failed site settings read is a 500 that is never stored", async ({ request }) => {
  const first = await request.get("/api/content/site");
  expect(first.status()).toBe(500);
  expect(first.headers()["x-edge-cache"]).toBeUndefined();

  const second = await request.get("/api/content/site");
  expect(second.status()).toBe(500);
  expect(second.headers()["x-edge-cache"]).toBeUndefined();
});

test("a page whose site settings failed renders the default theme and is not stored", async ({ request }) => {
  const first = await request.get("/writing", { headers: { accept: "text/html" } });
  expect(first.status()).toBe(200);
  expect(await first.text()).toContain('data-site-theme="default"');
  expect(first.headers()["cache-control"]).toBe("private, no-store");

  const second = await request.get("/writing", { headers: { accept: "text/html" } });
  expect(second.headers()["x-edge-cache"]).toBeUndefined();
});
