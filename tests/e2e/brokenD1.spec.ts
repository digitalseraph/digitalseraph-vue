import { test, expect } from "@playwright/test";

// broken-d1 project only: the Worker on a D1 whose work table is gone, so every page's
// content index (and the work pages) fail to load.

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
