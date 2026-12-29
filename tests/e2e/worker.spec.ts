import { createHash } from "node:crypto";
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

// An error page is never stored, or the next visitor would get it with a 200.
test("a 404 page is not stored in the edge cache", async ({ request }) => {
  for (let i = 0; i < 2; i++) {
    const res = await request.get("/nope", { headers: { accept: "text/html" } });
    expect(res.status()).toBe(404);
    expect(res.headers()["x-edge-cache"]).toBeUndefined();
  }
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
// Pages with a query are never stored, so this requests the bare path. An earlier request in this
// build may already have stored it, so the first GET may be a MISS or a HIT.
test("a second GET /work is an edge cache HIT with max-age=0", async ({ request }) => {
  const first = await request.get("/work");
  expect(first.status()).toBe(200);
  expect(["MISS", "HIT"]).toContain(first.headers()["x-edge-cache"]);
  expect(first.headers()["cache-control"]).toBe("public, max-age=0, must-revalidate");

  await expect.poll(async () => (await request.get("/work")).headers()["x-edge-cache"]).toBe("HIT");
  const second = await request.get("/work");
  expect(second.headers()["cache-control"]).toBe("public, max-age=0, must-revalidate");
  expect(await second.text()).toEqual(await first.text());
  for (const [name, value] of Object.entries(securityHeaders)) {
    expect(second.headers()[name.toLowerCase()], name).toBe(value);
  }
});

test("GET / inlines the head script whose hash _headers pins", async ({ request }) => {
  const pinned = readFileSync("public/_headers", "utf8").match(/'sha256-([A-Za-z0-9+/=]+)'/)?.[1];
  const html = await (await request.get("/")).text();
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? "");
  const hashes = inline.map((src) => createHash("sha256").update(src).digest("base64"));
  expect(pinned).toBeTruthy();
  expect(hashes).toContain(pinned);
});

// The site theme is read from D1 per request, not baked in at build time.
test("SSR html carries data-site-theme from D1", async ({ request }) => {
  const { theme } = await (await request.get("/api/content/site")).json();
  const html = await (await request.get("/about")).text();
  const htmlTag = /<html\b[^>]*>/.exec(html)?.[0] ?? "";
  expect(htmlTag).toContain(`data-site-theme="${theme}"`);
  expect(htmlTag).toContain(`data-theme-name="${theme}"`);
});

// One URL per page: a trailing-slash path would otherwise render and be cached under its own key.
for (const [path, location] of [
  ["/writing/", "/writing"],
  ["/work/01-jump/", "/work/01-jump"],
]) {
  test(`${path} is a 301 to ${location}`, async ({ request }) => {
    const res = await request.get(path!, { maxRedirects: 0 });
    expect(res.status()).toBe(301);
    expect(res.headers()["location"]).toBe(location);
  });
}

// Browsers strip tabs and newlines from a Location, so a redirect to /<tab>/example.com would leave the site.
for (const path of ["/%09/example.com/", "/%0a/example.com/"]) {
  test(`${path} is a 404, not a redirect`, async ({ request }) => {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status()).toBe(404);
    expect(res.headers()["location"]).toBeUndefined();
  });
}

test("the title and employer in search and social data are the resume's", async ({ request }) => {
  const resume = await (await request.get("/api/content/resume")).json();
  const about = await (await request.get("/api/content/about")).json();
  const { company } = resume.experience.find((job: { end: string }) => job.end === "present");

  const aboutHtml = await (await request.get("/about")).text();
  const person = JSON.parse(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s.exec(aboutHtml)![1]!);
  expect(person).toMatchObject({ jobTitle: resume.header.title, worksFor: { name: company } });
  expect(aboutHtml).toContain(`property="og:description" content="${about.summary}"`);

  const homeHtml = await (await request.get("/")).text();
  const [, social] = /property="og:description" content="([^"]*)"/.exec(homeHtml)!;
  expect(social).toContain(`${resume.header.title} · 10+ years · `);
});

test("every page has its own description, its address and a picture that link previews show", async ({ request }) => {
  const paths = ["/", "/about", "/work", "/writing", "/resume", "/contact", "/work/01-jump"];
  const pages = await Promise.all(paths.map(async (path) => ({ path, html: await (await request.get(path)).text() })));
  const tag = (html: string, pattern: RegExp) => pattern.exec(html)?.[1];
  const descriptions = pages.map(({ html }) => tag(html, /<meta name="description" content="([^"]+)"/));
  expect(new Set(descriptions).size).toBe(paths.length);
  expect(descriptions).not.toContain(undefined);

  for (const { path, html } of pages) {
    const address = `https://digitalseraph.com${path}`;
    expect(html.match(/<link rel="canonical"/g), path).toHaveLength(1);
    expect(tag(html, /<link rel="canonical" href="([^"]*)"/), path).toBe(address);
    expect(tag(html, /property="og:url" content="([^"]*)"/), path).toBe(address);
    expect(html, path).toContain('type="application/rss+xml"');
    const picture = new URL(tag(html, /property="og:image" content="([^"]*)"/)!);
    const res = await request.get(picture.pathname);
    expect([res.status(), res.headers()["content-type"]], path).toEqual([200, "image/png"]);
  }
});

// While a deploy spreads, a page can ask for a file that is not everywhere yet. A browser that kept
// that answer would have a broken page for as long as it kept it.
test("a missing build file is a small 404 that nobody keeps, and a file that is there is kept", async ({ request }) => {
  for (const path of ["/_nuxt/no-such-file.js", "/_nuxt/no-such-file.css?v=1", "/_nuxt/builds/meta/no-such-build.json"]) {
    const missing = await request.get(path);
    expect(missing.status(), path).toBe(404);
    expect(missing.headers()["cache-control"], path).toBe("no-store");
    expect(missing.headers()["x-content-type-options"], path).toBe("nosniff");
    expect((await missing.body()).length, path).toBeLessThan(100);
  }
  const [script] = /\/_nuxt\/[\w-]+\.js/.exec(await (await request.get("/")).text())!;
  const found = await request.get(script);
  expect([found.status(), found.headers()["cache-control"]]).toEqual([200, "public, max-age=31536000, immutable"]);
});
