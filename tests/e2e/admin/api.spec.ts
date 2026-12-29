import { test, expect, type APIRequestContext, type APIResponse } from "@playwright/test";
import { signIn } from "./session";

// Every test uses its own slugs and deletes them, so specs in this project do not depend on order.
const post = (title: string) => ({ title, date: "2099-01-01", tags: [], excerpt: "An e2e post." });
const CODE_BODY = "Intro paragraph.\n\n```ts\nconst answer: number = 42;\n```\n";

type Api = ReturnType<typeof makeApi>;
type Item = { draftUpdatedAt: number | null; publishedAt: number | null };

// Unsafe methods need the token and a same-origin Origin header, which a browser adds on its own.
function makeApi(request: APIRequestContext, csrf: string, origin: string) {
  const call = (method: "get" | "post" | "put" | "delete", path: string, data?: unknown) =>
    request[method](`/api/admin/${path}`, { headers: { "x-csrf-token": csrf, origin }, ...(data === undefined ? {} : { data }) });
  return {
    get: (path: string) => call("get", path),
    post: (path: string, data?: unknown) => call("post", path, data),
    put: (path: string, data: unknown) => call("put", path, data),
    del: (path: string) => call("delete", path),
  };
}

function expectPrivate(res: APIResponse) {
  expect(res.headers()["cache-control"]).toBe("private, no-store");
  expect(res.headers()["x-robots-tag"]).toBe("noindex, nofollow");
}

/**
 * A public read that cannot be served from, or stored in, the edge cache: the Worker never caches a request
 * with an Authorization header. The `x-edge-cache` header is how a cached answer announces itself, so its
 * absence proves the read went to the origin.
 */
async function fresh(request: APIRequestContext, path: string): Promise<APIResponse> {
  const res = await request.get(path, { headers: { authorization: "Bearer bypass-the-edge-cache" } });
  expect(res.headers()["x-edge-cache"], `${path} was served through the edge cache`).toBeUndefined();
  return res;
}

let api: Api;
/** What a test has created, as `<type>/<slug>`. */
let created: string[] = [];

test.beforeEach(async ({ baseURL, context }) => {
  const { csrf } = await signIn(context, baseURL!);
  api = makeApi(context.request, csrf, baseURL!);
  created = [];
});

test.afterEach(async () => {
  for (const path of created) await api.del(`items/${path}`);
});

/** Creates a post and saves a valid draft of it; returns the item the way the editor holds it. */
async function newPost(slug: string, title: string, bodyMd = "Body."): Promise<Item> {
  created.push(`writing/${slug}`);
  expect((await api.post(`items/writing/${slug}`, { title })).status()).toBe(201);
  const item = (await (await api.get(`items/writing/${slug}`)).json()) as Item;
  const saved = await api.put(`draft/writing/${slug}`, {
    data: post(title),
    bodyMd,
    base: item.draftUpdatedAt,
    basePublishedAt: item.publishedAt,
  });
  expect(saved.status()).toBe(200);
  return (await (await api.get(`items/writing/${slug}`)).json()) as Item;
}

const publish = (slug: string, base: number | null) => api.post(`publish/writing/${slug}`, { base });

test("create, save and publish a post makes it live on the next request", async ({ playwright, baseURL }) => {
  const slug = "2099-01-01-e2e-live";
  const item = await newPost(slug, "E2E live post", CODE_BODY);

  const res = await publish(slug, item.draftUpdatedAt);
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, purge: "not-configured" });

  // A visitor with no cookies, so nothing admin-only can leak into what is checked.
  const visitor = await playwright.request.newContext({ baseURL: baseURL! });
  const page = await fresh(visitor, `/writing/${slug}`);
  expect(page.status()).toBe(200);
  const html = await page.text();
  expect(html).toContain("E2E live post");
  // A highlighted block: the Worker's own Shiki run puts its colours on the spans inside the pre.
  expect(html).toMatch(/<pre[^>]*shiki[\s\S]*?--shiki-default:#/);
  await visitor.dispose();
});

test("a fresh read bypasses the edge copy that a plain read keeps serving", async ({ request }) => {
  const slug = "2099-01-14-e2e-bypass";
  const before = await request.get("/api/content/writing");
  expect(before.headers()["x-edge-cache"]).toMatch(/^(HIT|MISS)$/);
  expect(await before.text()).not.toContain(slug);

  const item = await newPost(slug, "Bypass");
  expect((await publish(slug, item.draftUpdatedAt)).status()).toBe(200);
  // No purge is configured, so the plain read still gets the copy stored before the publish.
  const stale = await request.get("/api/content/writing");
  expect(stale.headers()["x-edge-cache"]).toBe("HIT");
  expect(await stale.text()).not.toContain(slug);
  expect(await (await fresh(request, "/api/content/writing")).text()).toContain(slug);
});

test("a new post is invisible until published", async ({ request }) => {
  const slug = "2099-01-02-e2e-hidden";
  await newPost(slug, "E2E hidden post");

  expect((await fresh(request, `/writing/${slug}`)).status()).toBe(404);
  for (const path of ["/api/content/writing", "/feed.xml", "/sitemap.xml"]) {
    const res = await fresh(request, path);
    expect(res.status()).toBe(200);
    expect(await res.text(), path).not.toContain(slug);
  }
});

test("discarding a draft leaves the live page unchanged", async ({ request }) => {
  const slug = "2099-01-03-e2e-discard";
  const first = await newPost(slug, "Live title");
  expect((await publish(slug, first.draftUpdatedAt)).status()).toBe(200);

  const live = (await (await api.get(`items/writing/${slug}`)).json()) as Item;
  const saved = await api.put(`draft/writing/${slug}`, {
    data: post("Draft title"),
    base: live.draftUpdatedAt,
    basePublishedAt: live.publishedAt,
  });
  const { draftUpdatedAt } = (await saved.json()) as { draftUpdatedAt: number };
  expect(await (await fresh(request, `/writing/${slug}`)).text()).not.toContain("Draft title");

  expect(await (await api.del(`draft/writing/${slug}?base=${draftUpdatedAt}`)).json()).toEqual({ ok: true });
  expect(await (await fresh(request, `/writing/${slug}`)).text()).toContain("Live title");
  expect(await (await api.get(`items/writing/${slug}`)).json()).toMatchObject({ hasDraft: false, data: { title: "Live title" } });
});

test("a stale base gets 409", async () => {
  const slug = "2099-01-04-e2e-stale-base";
  const item = await newPost(slug, "First");
  const stale = { data: post("Second"), base: item.draftUpdatedAt! - 1, basePublishedAt: item.publishedAt };
  const res = await api.put(`draft/writing/${slug}`, stale);
  expect(res.status()).toBe(409);
  expect(await res.json()).toEqual({ ok: false, reason: "conflict" });
  expect(await (await api.get(`items/writing/${slug}`)).json()).toMatchObject({ data: { title: "First" } });
});

test("a stale discard gets 409", async () => {
  const slug = "2099-01-05-e2e-stale-discard";
  const first = await newPost(slug, "Live title");
  await publish(slug, first.draftUpdatedAt);
  const live = (await (await api.get(`items/writing/${slug}`)).json()) as Item;
  const saved = await api.put(`draft/writing/${slug}`, {
    data: post("Draft"),
    base: live.draftUpdatedAt,
    basePublishedAt: live.publishedAt,
  });
  const { draftUpdatedAt } = (await saved.json()) as { draftUpdatedAt: number };

  const res = await api.del(`draft/writing/${slug}?base=${draftUpdatedAt - 1}`);
  expect(res.status()).toBe(409);
  expect(await res.json()).toEqual({ ok: false, reason: "conflict" });
  expect(await (await api.get(`items/writing/${slug}`)).json()).toMatchObject({ hasDraft: true });
});

test("a stale publish gets 409 and leaves the live page unchanged", async ({ request }) => {
  const slug = "2099-01-06-e2e-stale-publish";
  const first = await newPost(slug, "Live title");
  await publish(slug, first.draftUpdatedAt);
  const live = (await (await api.get(`items/writing/${slug}`)).json()) as Item;
  // Another tab saved after this editor loaded.
  const saved = await api.put(`draft/writing/${slug}`, {
    data: post("Other tab title"),
    base: live.draftUpdatedAt,
    basePublishedAt: live.publishedAt,
  });
  const { draftUpdatedAt } = (await saved.json()) as { draftUpdatedAt: number };

  const stale = await publish(slug, draftUpdatedAt - 1);
  expect(stale.status()).toBe(409);
  expect(await stale.json()).toEqual({ ok: false, reason: "conflict" });
  expect(await (await fresh(request, `/writing/${slug}`)).text()).toContain("Live title");
  expect(await (await fresh(request, `/writing/${slug}`)).text()).not.toContain("Other tab title");
});

test("a save from a tab opened before another publish gets 409", async () => {
  const slug = "2099-01-07-e2e-old-tab";
  const old = await newPost(slug, "Old tab");
  // The editor in another tab publishes; this tab still holds the earlier stamps.
  expect((await publish(slug, old.draftUpdatedAt)).status()).toBe(200);

  const res = await api.put(`draft/writing/${slug}`, {
    data: post("Lost edit"),
    base: null,
    basePublishedAt: old.publishedAt,
  });
  expect(res.status()).toBe(409);
  expect(await res.json()).toEqual({ ok: false, reason: "conflict" });
});

test("PUT without x-csrf-token is 403", async ({ context }) => {
  const res = await context.request.put("/api/admin/draft/writing/2099-01-08-e2e-csrf", {
    data: { data: post("x"), base: null, basePublishedAt: null },
  });
  expect(res.status()).toBe(403);
  expectPrivate(res);
});

for (const type of ["writing", "work"] as const) {
  test(`DELETE of an item of ${type} needs the session, its token and this site as the origin`, async ({ baseURL, context, playwright }) => {
    const path = `items/${type}/2099-01-15-e2e-guarded`;
    created.push(path.replace("items/", ""));
    expect((await api.post(path, { title: "Guarded" })).status()).toBe(201);
    const { csrf } = (await (await context.request.get("/api/admin/session")).json()) as { csrf: string };
    const visitor = await playwright.request.newContext({ baseURL: baseURL! });
    const own = { "x-csrf-token": csrf, origin: baseURL! };

    // Each lacks one thing only.
    const refused = {
      "no session": [401, await visitor.delete(`/api/admin/${path}`, { headers: own })],
      "no token": [403, await context.request.delete(`/api/admin/${path}`, { headers: { origin: own.origin } })],
      "a foreign origin": [403, await context.request.delete(`/api/admin/${path}`, { headers: { ...own, origin: "https://example.com" } })],
    } as const;
    for (const [name, [status, res]] of Object.entries(refused)) {
      expect(res.status(), name).toBe(status);
      expectPrivate(res);
    }
    await visitor.dispose();
    expect(await (await api.get(path)).json()).toMatchObject({ data: { title: "Guarded" } });
    expect((await context.request.delete(`/api/admin/${path}`, { headers: own })).status()).toBe(200);
  });
}

// The router decodes unreserved characters (`%77` is `w`), which is the same item; nothing else may resolve.
test("a ref that only looks like another item is a 404, not that item", async () => {
  const slug = "2099-01-09-e2e-encoded";
  await newPost(slug, "Encoded");
  expect((await api.get(`items/%77riting/${slug}`)).status()).toBe(200);
  for (const path of [
    `items/writing%2F${slug}`,
    `items/writing%252F${slug}`,
    `items/writing/%2e${slug}`,
    `items/writing/${slug}%00`,
    `items/writing/${slug}%2F`,
    `items/writing/${slug.toUpperCase()}`,
    "items/writing",
    "items/work/a/b",
    "items/about%2Fx",
  ]) {
    const res = await api.get(path);
    expect(res.status(), path).toBe(404);
  }
});

test("bad bodies and queries are 400 with issues, never 500", async ({ baseURL, context }) => {
  const slug = "2099-01-10-e2e-bad-input";
  await newPost(slug, "Bad input");
  const csrf = (await (await context.request.get("/api/admin/session")).json()).csrf as string;
  const raw = (body: string) =>
    context.request.put(`/api/admin/draft/writing/${slug}`, {
      headers: { "x-csrf-token": csrf, origin: baseURL!, "content-type": "application/json" },
      data: body,
    });

  for (const body of ["{not json", "", "null", "[]", '{"data":{},"base":-1,"basePublishedAt":null}', '{"data":[],"base":null,"basePublishedAt":null}']) {
    const res = await raw(body);
    expect(res.status(), body).toBe(400);
    expect(Array.isArray((await res.json()).issues), body).toBe(true);
  }
  expect((await api.post(`items/writing/${slug}`, { title: "" })).status()).toBe(400);
  expect((await api.post(`publish/writing/${slug}`, {})).status()).toBe(400);
  for (const base of ["", "abc", "-1", "1.5", "1&base=2"]) {
    expect((await api.del(`draft/writing/${slug}?base=${base}`)).status(), base).toBe(400);
  }
  expect((await api.del(`draft/writing/${slug}`)).status()).toBe(400);
  // data over the cap
  const big = await api.put(`draft/writing/${slug}`, { data: { title: "x".repeat(200_001) }, base: null, basePublishedAt: null });
  expect(big.status()).toBe(400);
});

test("an invalid draft saves with issues but does not publish (422)", async () => {
  const slug = "2099-01-11-e2e-invalid";
  const item = await newPost(slug, "Invalid");
  const saved = await api.put(`draft/writing/${slug}`, {
    data: { ...post("Invalid"), date: "01/01/2099" },
    base: item.draftUpdatedAt,
    basePublishedAt: item.publishedAt,
  });
  const body = (await saved.json()) as { draftUpdatedAt: number; issues: unknown[] };
  expect(saved.status()).toBe(200);
  expect(body.issues).toHaveLength(1);

  const res = await publish(slug, body.draftUpdatedAt);
  expect(res.status()).toBe(422);
  expect((await res.json()).issues[0].path).toEqual(["date"]);
});

test("creating an existing slug is 409, a singleton ref is 404, and delete reports the purge", async ({ request }) => {
  const slug = "2099-01-12-e2e-create-delete";
  const item = await newPost(slug, "Create delete");
  const again = await api.post(`items/writing/${slug}`, { title: "Again" });
  expect(again.status()).toBe(409);
  expect(await again.json()).toEqual({ ok: false, reason: "exists" });
  expect((await api.post("items/about", { title: "x" })).status()).toBe(404);
  expect((await api.del("items/site")).status()).toBe(404);

  // A draft was never public: nothing to purge. A published post is purged (not configured here).
  await publish(slug, item.draftUpdatedAt);
  expect((await fresh(request, `/writing/${slug}`)).status()).toBe(200);
  expect(await (await api.del(`items/writing/${slug}`)).json()).toEqual({ ok: true, purge: "not-configured" });
  expect((await fresh(request, `/writing/${slug}`)).status()).toBe(404);
  expect((await api.del(`items/writing/${slug}`)).status()).toBe(404);

  const draftOnly = "2099-01-12-e2e-draft-only";
  created.push(`writing/${draftOnly}`);
  await api.post(`items/writing/${draftOnly}`, { title: "Draft only" });
  expect(await (await api.del(`items/writing/${draftOnly}`)).json()).toEqual({ ok: true, purge: null });
});

test("preview is the publish renderer: HTML is text, no javascript: links, and bad bodies are 400", async () => {
  const html = "<img src=x onerror=alert(1)>";
  const res = await api.post("preview", { bodyMd: `Hi ${html} [x](javascript:alert(1))\n\n\`\`\`ts\nlet a = 1;\n\`\`\`` });
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.type).toBe("minimark");
  expect(body.value[0]).toEqual(["p", {}, `Hi ${html} `, ["a", expect.not.objectContaining({ href: expect.anything() }), "x"]]);
  expect((await api.post("preview", { bodyMd: 1 })).status()).toBe(400);
  expect((await api.post("preview", { bodyMd: "x".repeat(200_001) })).status()).toBe(400);
});

test("preview answers 422 on bodyMd for Markdown that cannot render, and a leading rule renders", async () => {
  const broken = await api.post("preview", { bodyMd: ">".repeat(101) + " too deep" });
  expect(broken.status()).toBe(422);
  expect(await broken.json()).toMatchObject({ issues: [{ path: ["bodyMd"] }] });
  const rule = await api.post("preview", { bodyMd: "---\nJust a sentence.\n---\n\nBody" });
  expect(JSON.stringify(await rule.json())).toContain("Just a sentence.");
});

test("a draft whose Markdown cannot render is 422 on publish and nothing goes live", async ({ request }) => {
  const slug = "2099-01-15-e2e-broken-md";
  const item = await newPost(slug, "Broken", ">".repeat(101) + " too deep");
  const res = await publish(slug, item.draftUpdatedAt);
  expect(res.status()).toBe(422);
  expect(await res.json()).toMatchObject({ issues: [{ path: ["bodyMd"] }] });
  expect((await fresh(request, `/writing/${slug}`)).status()).toBe(404);
});

test("POST /api/admin/purge reports the purge result and needs the CSRF token", async ({ context }) => {
  expect(await (await api.post("purge")).json()).toEqual({ purge: "not-configured" });
  expect((await context.request.post("/api/admin/purge")).status()).toBe(403);
});

test("a post with literal HTML and a footnote renders and hydrates without a mismatch", async ({ page }) => {
  const slug = "2099-01-16-e2e-literal-html";
  const literal = ['<div id="__NUXT_DATA__">junk-payload</div>', '<img name="getElementById" src="/favicon.svg">', "Press <kbd>K</kbd> <!-- note --> now"];
  const body = `Safe paragraph[^smith(2020)].\n\n${literal.join("\n\n")}\n\n<del>\n\n- item\n\n</del>\n\n## teleports\n\n[^smith(2020)]: The note.`;
  const item = await newPost(slug, "Literal HTML", body);
  expect((await publish(slug, item.draftUpdatedAt)).status()).toBe(200);

  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (/hydration/i.test(msg.text())) errors.push(msg.text());
  });
  // The Authorization header keeps this read out of the edge cache.
  await page.setExtraHTTPHeaders({ authorization: "Bearer bypass-the-edge-cache" });
  await page.goto(`/writing/${slug}`);

  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await expect(page.getByText("Safe paragraph")).toBeVisible();
  for (const typed of literal) await expect(page.getByText(typed)).toBeVisible();
  expect(await page.evaluate(() => document.getElementById("__NUXT_DATA__")?.tagName)).toBe("SCRIPT");
  expect(await page.evaluate(() => typeof document.getElementById)).toBe("function");
  expect(await page.evaluate(() => document.getElementById("teleports")?.tagName)).not.toBe("H2");
  // Both footnote links point at an element that is on the page.
  for (const [link, target] of [["[data-footnote-ref]", "LI"], ["[data-footnote-backref]", "A"]] as const) {
    const id = (await page.locator(link).getAttribute("href"))!.slice(1);
    expect(await page.evaluate((id) => document.getElementById(id)?.tagName, id)).toBe(target);
  }
  expect(errors).toEqual([]);
});

test("every admin API response is private, no-store", async () => {
  const slug = "2099-01-13-e2e-headers";
  const item = await newPost(slug, "Headers");
  const responses = [
    await api.get("items"),
    await api.get(`items/writing/${slug}`),
    await api.get("items/writing/does-not-exist"),
    await api.get("items/nope"),
    await api.put(`draft/writing/${slug}`, { data: post("x"), base: 1, basePublishedAt: null }),
    await api.put(`draft/writing/${slug}`, "bad"),
    await api.post(`publish/writing/${slug}`, {}),
    await api.post(`publish/writing/${slug}`, { base: item.draftUpdatedAt! + 1 }),
    await api.post("preview", { bodyMd: "x" }),
    await api.post("purge"),
    await api.del(`draft/writing/${slug}?base=null`),
    await api.get("nope"),
  ];
  for (const res of responses) expectPrivate(res);
  expect(responses.map((r) => r.status())).toEqual([200, 200, 404, 404, 409, 400, 400, 409, 200, 200, 409, 404]);
});
