// @vitest-environment node
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import guard from "../../server/middleware/20.admin-guard";
import trailingSlash from "../../server/middleware/05.trailing-slash";
import { readHeaderRule } from "../../app/utils/headersFile";
import { ORIGIN, adminEnv, adminEvent, sessionCookie } from "./adminEvent";

const run = async (...args: Parameters<typeof adminEvent>) => {
  const { event, res } = adminEvent(...args);
  const error = await Promise.resolve(guard(event)).then(
    () => undefined,
    (e: { statusCode: number }) => e,
  );
  return { event, res, error };
};
const spyOnError = () => vi.spyOn(console, "error").mockImplementation(() => {});

afterEach(() => vi.restoreAllMocks());

describe("admin guard", () => {
  it("503 on /admin when ADMIN_SESSION_SECRET is short, and logs no value", async () => {
    const error = spyOnError();
    const result = await run("/admin", { env: { ...adminEnv, ADMIN_SESSION_SECRET: "short-secret-value" } });
    expect(result.error).toMatchObject({ statusCode: 503 });
    expect(error.mock.calls).toEqual([["[admin] disabled: ADMIN_SESSION_SECRET must be at least 32 characters"]]);
  });

  it("503 on /admin/auth/login when config is missing", async () => {
    spyOnError();
    expect((await run("/admin/auth/login", { env: {} })).error).toMatchObject({ statusCode: 503 });
  });

  it("503 even with a valid session cookie when config is missing", async () => {
    spyOnError();
    const headers = { cookie: await sessionCookie() };
    expect((await run("/api/admin/items", { env: {}, headers })).error).toMatchObject({ statusCode: 503 });
  });

  it("302 to login with the redirect for /Admin/work/x", async () => {
    const { res, error } = await run("/Admin/work/x");
    expect(error).toBeUndefined();
    expect(res.statusCode).toBe(302);
    expect(res.getHeader("location")).toBe("/admin/auth/login?redirect=%2Fadmin%2Fwork%2Fx");
  });

  it("302 to login with the redirect /admin when the path does not decode", async () => {
    const { res } = await run("/admin/%E0%A4%A");
    expect(res.getHeader("location")).toBe("/admin/auth/login?redirect=%2Fadmin");
  });

  it("401 on /api/Admin/items without a session", async () => {
    expect((await run("/api/Admin/items")).error).toMatchObject({ statusCode: 401 });
  });

  it("403 on POST /api/admin/items/work/x without the CSRF token", async () => {
    const headers = { cookie: await sessionCookie(), origin: ORIGIN };
    const { event, error } = await run("/api/admin/items/work/x", { method: "POST", headers });
    expect(error).toMatchObject({ statusCode: 403 });
    expect(event.context.adminSession).toBeUndefined();
  });

  it("passes a same-origin POST with the CSRF token, with no x-forwarded-proto header", async () => {
    const headers = { cookie: await sessionCookie(), origin: ORIGIN, "x-csrf-token": "csrf-token" };
    const { event, error } = await run("/api/admin/items/work/x", { method: "POST", headers });
    expect(error).toBeUndefined();
    expect(event.context.adminSession).toMatchObject({ csrf: "csrf-token" });
  });

  it("passes a signed-in GET and stores the session", async () => {
    const { event, res, error } = await run("/admin/work", { headers: { cookie: await sessionCookie() } });
    expect(error).toBeUndefined();
    expect(res.statusCode).toBe(200);
    expect(event.context.adminSession).toMatchObject({ userId: 42, login: "me", csrf: "csrf-token" });
  });

  it("passes the auth area through without a session", async () => {
    const { event, res, error } = await run("/admin/auth/login");
    expect(error).toBeUndefined();
    expect(res.getHeader("location")).toBeUndefined();
    expect(event.context.adminSession).toBeUndefined();
  });

  // Nothing but the two sign-in routes may pass without a session: any other spelling or method would
  // fall through to the page renderer, which answers with the admin's client bundle.
  it.each([
    ["GET", "/admin/auth"],
    ["GET", "/admin/auth/nope"],
    ["GET", "/admin/auth/login/x"],
    ["GET", "/admin/auth%2Flogin"],
    ["GET", "/admin/auth%2Fnope"],
    ["GET", "/ADMIN/auth/login"],
    ["GET", "/admin//auth/login"],
    ["GET", "/admin/auth/%6Cogin"],
    ["POST", "/admin/auth/login"],
    ["HEAD", "/admin/auth/callback"],
  ])("404 on %s %s, signed in or not", async (method, path) => {
    for (const headers of [{}, { cookie: await sessionCookie() }]) {
      const { res, error } = await run(path, { method, headers });
      expect(error).toMatchObject({ statusCode: 404 });
      expect(res.getHeader("cache-control")).toBe("private, no-store");
      expect(res.getHeader("x-robots-tag")).toBe("noindex, nofollow");
      expect(res.getHeader("cross-origin-opener-policy")).toBe("same-origin");
    }
  });

  it("passes the sign-in routes with a query", async () => {
    for (const path of ["/admin/auth/login?redirect=%2Fadmin", "/admin/auth/callback?code=x&state=y"]) {
      expect((await run(path)).error, path).toBeUndefined();
    }
  });

  it("sets no-store and noindex on every admin response, including the 503", async () => {
    spyOnError();
    const results = [
      await run("/admin", { env: {} }),
      await run("/admin"),
      await run("/admin/auth/login"),
      await run("/api/admin/items"),
      await run("/admin", { headers: { cookie: await sessionCookie() } }),
    ];
    for (const { res } of results) {
      expect(res.getHeader("cache-control")).toBe("private, no-store");
      expect(res.getHeader("x-robots-tag")).toBe("noindex, nofollow");
      expect(res.getHeader("cross-origin-opener-policy")).toBe("same-origin");
    }
  });

  it("sets them on the trailing-slash redirect too, which answers before the guard", async () => {
    const admin = adminEvent("/admin/work/");
    await trailingSlash(admin.event);
    expect(admin.res.statusCode).toBe(301);
    expect(admin.res.getHeader("cache-control")).toBe("private, no-store");
    expect(admin.res.getHeader("x-robots-tag")).toBe("noindex, nofollow");
    expect(admin.res.getHeader("cross-origin-opener-policy")).toBe("same-origin");

    // A spelling only Nuxt's route rules take for the admin.
    const odd = adminEvent("/work/..%2Fadmin/");
    odd.event.context._nitro = { routeRules: { ssr: false } };
    await trailingSlash(odd.event);
    expect(odd.res.statusCode).toBe(301);
    expect(odd.res.getHeader("cache-control")).toBe("private, no-store");
    expect(odd.res.getHeader("x-robots-tag")).toBe("noindex, nofollow");
    expect(odd.res.getHeader("cross-origin-opener-policy")).toBe("same-origin");

    const site = adminEvent("/work/");
    site.event.context._nitro = { routeRules: { headers: {} } };
    await trailingSlash(site.event);
    expect(site.res.statusCode).toBe(301);
    expect(site.res.getHeader("cache-control")).toBeUndefined();
    expect(site.res.getHeader("x-robots-tag")).toBeUndefined();
    expect(site.res.getHeader("cross-origin-opener-policy")).toBeUndefined();
  });

  it("allows same-origin framing on /admin/preview only", async () => {
    expect((await run("/Admin/preview?theme=default")).res.getHeader("x-frame-options")).toBe("SAMEORIGIN");
    expect((await run("/admin")).res.getHeader("x-frame-options")).toBeUndefined();
    expect((await run("/admin/preview/x")).res.getHeader("x-frame-options")).toBeUndefined();
  });

  it("lets the editor frame /admin/preview in the report-only policy, and changes nothing else in it", async () => {
    const name = "Content-Security-Policy-Report-Only";
    const policy = readHeaderRule(readFileSync("public/_headers", "utf8"), "/*")[name]!;
    const policyOf = async (path: string) => {
      const { event, res } = adminEvent(path);
      // Nitro sets the site-wide headers from the route rules before any middleware.
      res.setHeader(name, policy);
      await guard(event);
      return res.getHeader(name);
    };
    expect(policy).toContain("; frame-ancestors 'none';");
    expect(await policyOf("/Admin/preview?x")).toBe(policy.replace("frame-ancestors 'none'", "frame-ancestors 'self'"));
    for (const path of ["/admin", "/admin/preview/x", "/work"]) expect(await policyOf(path), path).toBe(policy);
  });

  // Nuxt matches route rules on more spellings than the router: /work/..%2Fadmin gets the admin's
  // `ssr: false`, so without this it would answer 200 with the admin's client bundle.
  it("needs a session for any path Nuxt would render in the browser only", async () => {
    const { event, res } = adminEvent("/work/..%2Fadmin");
    event.context._nitro = { routeRules: { ssr: false } };
    await guard(event);
    expect(res.statusCode).toBe(302);
    expect(res.getHeader("location")).toBe("/admin/auth/login?redirect=%2Fadmin");
    expect(res.getHeader("cache-control")).toBe("private, no-store");
  });

  it("leaves /work and /administrator untouched", async () => {
    for (const path of ["/work", "/administrator"]) {
      const { res, error } = await run(path, { env: {} });
      expect(error).toBeUndefined();
      expect(res.getHeaderNames()).toEqual([]);
    }
  });
});
