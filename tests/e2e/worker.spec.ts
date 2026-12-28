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

// Studio routes have no asset; run_worker_first sends them to the Worker.
test("/_studio starts the GitHub sign-in and is not indexed", async ({ request }) => {
  const res = await request.get("/_studio", { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  expect(res.headers().location).toBe("/__nuxt_studio/auth/github");
  expect(res.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  expect(res.headers()["strict-transport-security"]).toBe(securityHeaders["Strict-Transport-Security"]);
});

test("/sw.js is Studio's service worker, not the 404 page", async ({ request }) => {
  const res = await request.get("/sw.js");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("javascript");
});
