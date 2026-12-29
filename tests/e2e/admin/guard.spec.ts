import { readFileSync } from "node:fs";
import { test, expect, type APIResponse } from "@playwright/test";
import { readHeaderRule } from "../../../app/utils/headersFile";
import { signIn } from "./session";

/** Only a page rendered in the browser (`ssr: false`, the admin) has this in its HTML. */
const CLIENT_RENDERED = 'data-ssr="false"';

function expectPrivate(res: APIResponse) {
  expect(res.headers()["cache-control"]).toBe("private, no-store");
  expect(res.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  expect(res.headers()["cross-origin-opener-policy"]).toBe("same-origin");
  expect(res.headers()["x-edge-cache"]).toBeUndefined();
}

test("/admin without a session redirects to /admin/auth/login", async ({ request }) => {
  const res = await request.get("/admin", { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  expect(res.headers()["location"]).toBe("/admin/auth/login?redirect=%2Fadmin");
  expectPrivate(res);
});

for (const path of ["/ADMIN", "//admin", "/Admin/work/x", "/admin%2Fwork"]) {
  test(`${path} is guarded too`, async ({ baseURL, request }) => {
    const res = await request.get(`${baseURL}${path}`, { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    expect(res.headers()["location"]).toMatch(/^\/admin\/auth\/login\?redirect=/);
    expectPrivate(res);
  });
}

// Only the Location is checked: the suite never contacts GitHub.
test("/admin/auth/login redirects to github.com with a state", async ({ baseURL, request }) => {
  const res = await request.get("/admin/auth/login", { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  const location = new URL(res.headers()["location"]!);
  expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
  expect(location.searchParams.get("state")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(location.searchParams.get("redirect_uri")).toBe(`${baseURL}/admin/auth/callback`);
  expect(res.headers()["set-cookie"]).toMatch(/^__Host-ds_oauth=/);
  expectPrivate(res);
});

test("a callback without the sign-in cookie is a plain 400", async ({ request }) => {
  const res = await request.get("/admin/auth/callback?code=x&state=y", { maxRedirects: 0 });
  expect(res.status()).toBe(400);
  expect(res.headers()["content-type"]).toMatch(/^text\/plain/);
  expect(await res.text()).toBe("Sign-in expired, start again.");
  expectPrivate(res);
});

test("signed in, /admin answers 200 with private, no-store and noindex", async ({ baseURL, context }) => {
  await signIn(context, baseURL!);
  const res = await context.request.get("/admin");
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain(CLIENT_RENDERED);
  expectPrivate(res);
});

test("signed in, /api/admin/session answers with the login and the CSRF token", async ({ baseURL, context }) => {
  const { csrf } = await signIn(context, baseURL!);
  const res = await context.request.get("/api/admin/session");
  expect(await res.json()).toEqual({ login: "e2e", csrf });
  expectPrivate(res);
});

test("a page rendered on the server carries no session", async ({ baseURL, context }) => {
  const { csrf } = await signIn(context, baseURL!);
  const html = await (await context.request.get("/admin/auth/nope", { headers: { accept: "text/html" } })).text();
  expect(html).toContain("admin-session");
  expect(html).not.toContain(csrf);
});

// The router, the route rules and the guard each read the path their own way: none of these may
// get the admin's page without a session.
for (const path of [
  "/%61dmin",
  "/%2561dmin",
  "/admin%2Fwork",
  "/admin%252Fwork",
  "/admin%23x",
  "/admin%3Fx",
  "/admin/",
  "/admin//",
  "//admin//work",
  "/AdMiN/preview",
  "/admin/./work",
  "/work/..%2Fadmin",
  "/admin/%E0%A4%A",
  "/admin/auth%2Flogin",
  "/admin/auth%2Fnope",
  "/ADMIN/auth/login",
  "/admin//auth/login",
  "/admin/auth/..%2F..%2Fadmin",
]) {
  test(`signed out, ${path} does not serve the admin page`, async ({ baseURL, request }) => {
    const res = await request.get(`${baseURL}${path}`, { maxRedirects: 0 });
    expect(res.status()).not.toBe(200);
    expect(await res.text()).not.toContain(CLIENT_RENDERED);
  });
}

test("an unknown path or method under /admin/auth is a private 404, not the admin page", async ({ baseURL, request }) => {
  const sent = [
    await request.get("/admin/auth/nope", { headers: { accept: "text/html" } }),
    await request.get("/admin/auth/nope", { headers: { accept: "application/json" } }),
    await request.get(`${baseURL}/admin/auth%2Fnope`, { headers: { accept: "text/html" } }),
    await request.post("/admin/auth/login", { headers: { accept: "text/html" } }),
  ];
  for (const res of sent) {
    expect(res.status(), res.url()).toBe(404);
    expect(await res.text(), res.url()).not.toContain(CLIENT_RENDERED);
    expectPrivate(res);
  }
});

test("/api/admin/items is 401 without a session", async ({ request }) => {
  const res = await request.get("/api/admin/items");
  expect(res.status()).toBe(401);
  expectPrivate(res);
});

test("an unknown admin API path is a private 404 when signed in", async ({ baseURL, context }) => {
  await signIn(context, baseURL!);
  for (const accept of ["text/html", "application/json"]) {
    const res = await context.request.get("/api/admin/nope", { headers: { accept } });
    expect(res.status()).toBe(404);
    expect(res.headers()["content-type"]).toBe("application/json");
    expectPrivate(res);
  }
});

// Real browser requests: Chromium stores the __Host- cookie and sends its own Origin header.
test("logout needs the CSRF token and a same-origin request", async ({ baseURL, context, page }) => {
  const { csrf } = await signIn(context, baseURL!);
  await page.goto("/api/admin/session");
  const logout = (headers: Record<string, string>) =>
    page.evaluate(async (h) => (await fetch("/api/admin/logout", { method: "POST", headers: h })).status, headers);

  expect(await logout({})).toBe(403);
  const crossOrigin = await context.request.post("/api/admin/logout", {
    headers: { origin: "https://evil.example", "x-csrf-token": csrf },
  });
  expect(crossOrigin.status()).toBe(403);
  expectPrivate(crossOrigin);

  expect(await logout({ "x-csrf-token": csrf })).toBe(200);
  // The cookie is gone.
  expect((await context.request.get("/api/admin/session")).status()).toBe(401);
});

for (const path of ["/admin/work", "/work/..%2Fadmin", "/x%2F..%2Fadmin", "/work/..%2Fadmin/auth/login"]) {
  test(`${path}/ redirects with the admin headers`, async ({ baseURL, request }) => {
    const res = await request.get(`${baseURL}${path}/`, { maxRedirects: 0 });
    expect(res.status()).toBe(301);
    expect(res.headers()["location"]).toBe(path);
    expectPrivate(res);
  });
}

test("a public trailing-slash redirect has no admin headers", async ({ request }) => {
  const res = await request.get("/work/", { maxRedirects: 0 });
  expect(res.status()).toBe(301);
  expect(res.headers()["location"]).toBe("/work");
  expect(res.headers()["cache-control"] ?? "").not.toContain("private");
  expect(res.headers()["x-robots-tag"]).toBeUndefined();
  expect(res.headers()["cross-origin-opener-policy"]).toBeUndefined();
});

test("/admin/preview sends x-frame-options SAMEORIGIN", async ({ request }) => {
  const res = await request.get("/admin/preview", { maxRedirects: 0 });
  expect(res.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  expect((await request.get("/admin", { maxRedirects: 0 })).headers()["x-frame-options"]).toBe("DENY");
});

test("only /admin/preview may be framed by its own origin in the report-only policy", async ({ baseURL, context }) => {
  await signIn(context, baseURL!);
  const policyOf = async (path: string) =>
    (await context.request.get(path)).headers()["content-security-policy-report-only"]!;
  const policy = readHeaderRule(readFileSync("public/_headers", "utf8"), "/*")["Content-Security-Policy-Report-Only"]!;
  expect(await policyOf("/admin")).toBe(policy);
  expect(policy).toContain("frame-ancestors 'none'");
  expect(await policyOf("/admin/preview")).toBe(policy.replace("frame-ancestors 'none'", "frame-ancestors 'self'"));
});

test("/admin and /admin/auth/login are 503 on the server with no admin config", async ({ baseURL, request }) => {
  // The main server runs two ports below this project's.
  const main = new URL(baseURL!);
  main.port = String(Number(main.port) - 2);
  for (const path of ["/admin", "/admin/auth/login", "/api/admin/session"]) {
    for (const accept of ["text/html", "application/json"]) {
      const res = await request.get(new URL(path, main).href, { headers: { accept }, maxRedirects: 0 });
      expect(res.status(), `${path} as ${accept}`).toBe(503);
      expectPrivate(res);
    }
  }
});
