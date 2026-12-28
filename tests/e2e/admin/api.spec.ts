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

let api: Api;
let created: string[] = [];

test.beforeEach(async ({ baseURL, context }) => {
  const { csrf } = await signIn(context, baseURL!);
  api = makeApi(context.request, csrf, baseURL!);
  created = [];
});

test.afterEach(async () => {
  for (const slug of created) await api.del(`items/writing/${slug}`);
});

/** Creates a post and saves a valid draft of it; returns the item the way the editor holds it. */
async function newPost(slug: string, title: string, bodyMd = "Body."): Promise<Item> {
  created.push(slug);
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
  const page = await visitor.get(`/writing/${slug}`);
  expect(page.status()).toBe(200);
  const html = await page.text();
  expect(html).toContain("E2E live post");
  // A highlighted block: the Worker's own Shiki run puts its colours on the spans inside the pre.
  expect(html).toMatch(/<pre[^>]*shiki[\s\S]*?--shiki-default:#/);
  await visitor.dispose();
});

test("a new post is invisible until published", async ({ request }) => {
  const slug = "2099-01-02-e2e-hidden";
  await newPost(slug, "E2E hidden post");

  expect((await request.get(`/writing/${slug}`)).status()).toBe(404);
  for (const path of ["/api/content/writing", "/feed.xml", "/sitemap.xml"]) {
    const res = await request.get(path);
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
  expect(await (await request.get(`/writing/${slug}`)).text()).not.toContain("Draft title");

  expect(await (await api.del(`draft/writing/${slug}?base=${draftUpdatedAt}`)).json()).toEqual({ ok: true });
  expect(await (await request.get(`/writing/${slug}`)).text()).toContain("Live title");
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
  expect(await (await request.get(`/writing/${slug}`)).text()).toContain("Live title");
  expect(await (await request.get(`/writing/${slug}`)).text()).not.toContain("Other tab title");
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
  const raw = (path: string, body: string) =>
    context.request.put(`/api/admin/draft/writing/${slug}`, {
      headers: { "x-csrf-token": csrf, origin: baseURL!, "content-type": "application/json" },
      data: body,
    });

  for (const body of ["{not json", "", "null", "[]", '{"data":{},"base":-1,"basePublishedAt":null}', '{"data":[],"base":null,"basePublishedAt":null}']) {
    const res = await raw(slug, body);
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
  // The public page is not fetched before the delete: the edge keeps a 200 until a purge, which is not configured here.
  await publish(slug, item.draftUpdatedAt);
  expect(await (await api.del(`items/writing/${slug}`)).json()).toEqual({ ok: true, purge: "not-configured" });
  expect((await request.get(`/writing/${slug}`)).status()).toBe(404);
  expect((await api.del(`items/writing/${slug}`)).status()).toBe(404);

  const draftOnly = "2099-01-12-e2e-draft-only";
  created.push(draftOnly);
  await api.post(`items/writing/${draftOnly}`, { title: "Draft only" });
  expect(await (await api.del(`items/writing/${draftOnly}`)).json()).toEqual({ ok: true, purge: null });
});

test("preview is the publish renderer: no event handlers or javascript: links, and bad bodies are 400", async () => {
  const md = 'Hi <img src=x onerror=alert(1)> [x](javascript:alert(1))\n\n```ts\nlet a = 1;\n```';
  const res = await api.post("preview", { bodyMd: md });
  expect(res.status()).toBe(200);
  const text = JSON.stringify(await res.json());
  expect(text).toContain('"type":"minimark"');
  expect(text).not.toMatch(/onerror|javascript:/);
  expect((await api.post("preview", { bodyMd: 1 })).status()).toBe(400);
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
    await api.del(`draft/writing/${slug}?base=null`),
    await api.get("nope"),
  ];
  for (const res of responses) expectPrivate(res);
  expect(responses.map((r) => r.status())).toEqual([200, 200, 404, 404, 409, 400, 400, 409, 200, 409, 404]);
});
