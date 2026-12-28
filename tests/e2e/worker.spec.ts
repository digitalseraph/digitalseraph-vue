import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { readHeaderRule } from "../../app/utils/headersFile";

// The site-wide security headers, as public/_headers sets them for assets.
const securityHeaders = readHeaderRule(readFileSync("public/_headers", "utf8"), "/*");

// Worker project only: the built Worker under `wrangler dev`, assets included.
test("/ is served", async ({ request }) => {
  const res = await request.get("/");
  expect(res.status()).toBe(200);
});

test("client navigation from /work opens a project", async ({ page }) => {
  await page.goto("/work");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await page.locator('a[href="/work/01-jump"]').first().click();
  await expect(page).toHaveURL(/\/work\/01-jump$/);
  await expect(page.getByRole("heading", { level: 1, name: "Jump" })).toBeVisible();
});

test("an unknown path shows the 404 page", async ({ page }) => {
  const res = await page.goto("/nope");
  expect(res?.status()).toBe(404);
  await expect(page.getByText("No such file or directory")).toBeVisible();
});

// No asset matches, so the Worker answers: it must send what _headers sends for assets.
test("a 404 from the Worker carries the site's security headers", async ({ request }) => {
  const res = await request.get("/nope");
  expect(res.status()).toBe(404);
  const headers = res.headers();
  expect(Object.keys(securityHeaders)).toContain("Content-Security-Policy-Report-Only");
  expect(Object.keys(securityHeaders)).toContain("Strict-Transport-Security");
  for (const [name, value] of Object.entries(securityHeaders)) {
    expect(headers[name.toLowerCase()], name).toBe(value);
  }
  expect(headers["content-security-policy"]).toBeUndefined();
});

// The public content API, served from D1 (needs a seeded or imported local D1).
test("GET /api/content/work lists 5 projects, newest first", async ({ request }) => {
  const res = await request.get("/api/content/work");
  expect(res.status()).toBe(200);
  const work = await res.json();
  expect(work).toHaveLength(5);
  const years = work.map((w: { year: number }) => w.year);
  expect(years).toEqual([...years].sort((a, b) => b - a));
});

test("GET /api/content/writing/2026-03-12-first-post is 404 (a draft)", async ({ request }) => {
  const res = await request.get("/api/content/writing/2026-03-12-first-post");
  expect(res.status()).toBe(404);
});

test("GET /api/content/writing lists no drafts", async ({ request }) => {
  const res = await request.get("/api/content/writing");
  expect(res.status()).toBe(200);
  const posts = await res.json();
  expect(posts.map((p: { stem: string }) => p.stem)).not.toContain("writing/2026-03-12-first-post");
});

test("GET /api/content/work/01-JUMP is 404", async ({ request }) => {
  const res = await request.get("/api/content/work/01-JUMP");
  expect(res.status()).toBe(404);
});

test("GET /api/content/writing?limit=0 is 400", async ({ request }) => {
  const res = await request.get("/api/content/writing?limit=0");
  expect(res.status()).toBe(400);
});

// Edge cache: Miniflare implements caches.default under wrangler dev.
// /work is still prerendered (served by assets, not the Worker) until Task 9, so this uses the API.
test("a second GET /api/content/work is an edge cache HIT with max-age=0", async ({ request }) => {
  // A unique query gives a fresh key, so an earlier run's cached copy cannot make the first GET a HIT.
  const path = `/api/content/work?run=${Date.now()}`;
  const first = await request.get(path);
  expect(first.status()).toBe(200);
  expect(first.headers()["x-edge-cache"]).toBe("MISS");
  expect(first.headers()["cache-control"]).toBe("public, max-age=0, must-revalidate");

  await expect.poll(async () => (await request.get(path)).headers()["x-edge-cache"]).toBe("HIT");
  const second = await request.get(path);
  expect(second.headers()["cache-control"]).toBe("public, max-age=0, must-revalidate");
  expect(await second.json()).toEqual(await first.json());
  for (const [name, value] of Object.entries(securityHeaders)) {
    expect(second.headers()[name.toLowerCase()], name).toBe(value);
  }
});
