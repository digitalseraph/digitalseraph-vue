import { test, expect, type APIRequestContext } from "@playwright/test";
import { MISCONFIGURED_STUDIO_PORTS } from "./studioPorts";

// Worker project only. nuxt-studio fails open or leaks config in its errors; the
// studio-guard middleware and studio-error-scrub plugin close that. See server/.
const ACCEPTS = ["text/html", "application/json"];
const get = (request: APIRequestContext, url: string, accept = "text/html") =>
  request.get(url, { maxRedirects: 0, headers: { Accept: accept } });

for (const [name, port] of Object.entries(MISCONFIGURED_STUDIO_PORTS)) {
  test(`${name}: Studio answers 503 and starts no sign-in`, async ({ request }) => {
    for (const path of ["/_studio", "/__nuxt_studio/auth/github"]) {
      for (const accept of ACCEPTS) {
        const res = await get(request, `http://localhost:${port}${path}`, accept);
        expect(res.status(), `${path} ${accept}`).toBe(503);
        expect(res.headers().location, `${path} ${accept}`).toBeUndefined();
        const body = await res.text();
        expect(body, `${path} ${accept}`).not.toContain("test-client-secret");
        expect(body, `${path} ${accept}`).not.toContain("test-client-id");
      }
    }
  });
}

test("misconfigured Studio does not affect the site", async ({ request }) => {
  const res = await get(request, `http://localhost:${MISCONFIGURED_STUDIO_PORTS["moderators-missing"]}/nope`);
  expect(res.status()).toBe(404);
});

test("/_studio refuses a redirect that leaves the site", async ({ request }) => {
  for (const redirect of ["/%5Cevil.example", "//evil.example", "https://evil.example"]) {
    const res = await get(request, `/_studio?redirect=${redirect}`);
    expect(res.status(), redirect).toBe(400);
    expect(res.headers().location, redirect).toBeUndefined();
  }
});

// nuxt-studio decodes the stored redirect once more on the callback, so an encoded "\"
// or tab would turn into "/\evil.example" there. The trailing-slash route reaches the same handler.
test("/_studio refuses encoded and trailing-slash redirect bypasses", async ({ request }) => {
  for (const url of ["/_studio?redirect=%2F%255Cevil.example", "/_studio?redirect=%2F%2509%2Fevil.example", "/_studio/?redirect=%2F%5Cevil.example"]) {
    const res = await get(request, url);
    expect(res.status(), url).toBe(400);
    expect(res.headers().location, url).toBeUndefined();
  }
});

test("the sign-in callback drops an unsafe stored redirect", async ({ request }) => {
  const res = await request.get("/__nuxt_studio/auth/github?code=x&state=y", {
    maxRedirects: 0,
    headers: { Cookie: "studio-redirect=%2F%255Cevil.example" },
  });
  const cleared = res.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie" && h.value.startsWith("studio-redirect=;"));
  expect(cleared.length).toBeGreaterThan(0);
  expect(cleared[0]?.value).toMatch(/Path=\//);
});

test("/_studio accepts a site path as redirect", async ({ request }) => {
  const res = await get(request, "/_studio?redirect=%2Fwork%2F01-jump");
  expect(res.status()).toBe(302);
  expect(res.headers().location).toBe("/__nuxt_studio/auth/github");
});

test("Studio errors carry no detail data", async ({ request }) => {
  for (const accept of ACCEPTS) {
    const res = await get(request, "/__nuxt_studio/auth/github?error=x&probe=leakcheck", accept);
    expect(res.status(), accept).toBe(401);
    expect(await res.text(), accept).not.toContain("leakcheck");
  }
});

test("Studio routes are not cached or indexed", async ({ request }) => {
  for (const path of ["/_studio", "/__nuxt_studio/auth/session"]) {
    const headers = (await get(request, path, "application/json")).headers();
    expect(headers["cache-control"], path).toBe("no-store");
    expect(headers["x-robots-tag"], path).toBe("noindex, nofollow");
  }
});
