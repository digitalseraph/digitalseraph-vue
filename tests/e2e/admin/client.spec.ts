import { readFileSync } from "node:fs";
import { test, expect, type JSHandle, type Page } from "@playwright/test";
import ts from "typescript";
import type { AdminApi } from "../../../app/composables/useAdminApi";
import { signIn } from "./session";

// The unit tests answer the client themselves. Here the real handlers do: the client's own source runs in a
// signed-in page of the built Worker, because no admin page uses it for content yet.

test.beforeEach(async ({ baseURL, context }) => {
  await context.route((url) => url.hostname !== "localhost", (route) => route.abort());
  // Sign-in answers with a redirect to GitHub, and a route does not see the hops of a redirect.
  await context.route("**/admin/auth/login*", (route) => route.fulfill({ contentType: "text/html", body: "Sign-in" }));
  await signIn(context, baseURL!);
});

/** The client in the page, with the page's own `$fetch`, cookies and address. Only Nuxt's `useState` is replaced. */
async function clientIn(page: Page): Promise<JSHandle<AdminApi>> {
  await page.goto("/admin");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  const source = readFileSync("app/composables/useAdminApi.ts", "utf8").replaceAll("import.meta.server", "false");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  return page.evaluateHandle<AdminApi>(`((exports) => {
    const useState = (_key, init) => ({ value: init() });
    ${outputText}
    return exports.useAdminApi();
  })({})`);
}

test("the client and the real handlers agree on create, save, conflict, publish, discard and delete", async ({ page }) => {
  const api = await clientIn(page);
  const result = await api.evaluate(async (client) => {
    const slug = "2099-02-01-e2e-client";
    const ref = { type: "writing", slug } as const;
    const data = { title: "Client", date: "2099-02-01", tags: [], excerpt: "An e2e post." };
    const statusOf = (call: Promise<unknown>) => call.then(() => "resolved", (error: { statusCode?: number }) => error.statusCode);

    // Left behind when an earlier run stopped half way.
    await client.remove("writing", slug).catch(() => {});
    const created = await client.create("writing", slug, "Client");
    const taken = await statusOf(client.create("writing", slug, "Client"));
    const base = { base: created.draftUpdatedAt, basePublishedAt: created.publishedAt };
    const saved = await client.saveDraft(ref, { data, bodyMd: "Body.", ...base });
    const stale = await client.saveDraft(ref, { data, ...base, base: 1 });
    const missing = await client.saveDraft({ type: "writing", slug: "2099-02-01-e2e-nope" }, { data, ...base });
    const refused = await statusOf(client.saveDraft(ref, { data, ...base, base: -1 }));
    if (!saved.ok) throw new Error("the first save failed");

    const stalePublish = await client.publish(ref, 1);
    const published = await client.publish(ref, saved.draftUpdatedAt);
    if (!published.ok) throw new Error("the publish failed");
    const again = await client.saveDraft(ref, { data: { ...data, date: "nope" }, base: null, basePublishedAt: published.publishedAt });
    if (!again.ok) throw new Error("the second save failed");
    const invalidPublish = await client.publish(ref, again.draftUpdatedAt);
    const staleDiscard = await client.discard(ref, 1);
    const discarded = await client.discard(ref, again.draftUpdatedAt);
    const nothingToPublish = await client.publish(ref, null);
    const item = await client.item(ref);
    const listed = (await client.lists()).writing.some((post) => post.slug === slug);
    const removed = await client.remove("writing", slug);
    const gone = await statusOf(client.item(ref));
    return {
      taken, saved, stale, missing, refused, stalePublish, published, again, invalidPublish,
      staleDiscard, discarded, nothingToPublish, hasDraft: item.hasDraft, listed, removed, gone,
    };
  });

  expect(result).toEqual({
    taken: 409,
    saved: { ok: true, draftUpdatedAt: expect.any(Number), issues: [] },
    stale: { ok: false, reason: "conflict" },
    missing: { ok: false, reason: "not-found" },
    refused: 400,
    stalePublish: { ok: false, status: 409, reason: "conflict" },
    published: { ok: true, publishedAt: expect.any(Number), purge: "not-configured" },
    again: { ok: true, draftUpdatedAt: expect.any(Number), issues: [{ path: ["date"], message: expect.any(String) }] },
    invalidPublish: { ok: false, status: 422, issues: [{ path: ["date"], message: expect.any(String) }] },
    staleDiscard: "conflict",
    discarded: "ok",
    nothingToPublish: { ok: false, status: 409, reason: "no-draft" },
    hasDraft: false,
    listed: true,
    removed: { ok: true, purge: "not-configured" },
    gone: 404,
  });
});

test("the client's preview, upload and purge match the real handlers", async ({ page }) => {
  const api = await clientIn(page);
  const pixel = [...readFileSync("tests/e2e/fixtures/pixel.png")];
  const result = await api.evaluate(async (client, bytes) => ({
    preview: await client.preview("Hi"),
    broken: await client.preview(">".repeat(101) + " too deep"),
    tooLong: await client.preview("x".repeat(200_001)),
    upload: await client.upload(new Blob([new Uint8Array(bytes)], { type: "image/png" })),
    notAnImage: await client.upload(new Blob(["text"])).then(() => "resolved", (error: { statusCode?: number }) => error.statusCode),
    purge: await client.purge(),
  }), pixel);

  expect(result).toEqual({
    preview: expect.objectContaining({ type: "minimark", value: [["p", {}, "Hi"]] }),
    broken: { ok: false, issues: [expect.objectContaining({ path: ["bodyMd"] })] },
    tooLong: { ok: false, issues: [expect.objectContaining({ path: ["bodyMd"] })] },
    upload: { key: expect.stringMatching(/\.png$/), url: expect.stringMatching(/^\/media\/.+\.png$/) },
    notAnImage: 415,
    purge: { purge: "not-configured" },
  });
});

test("an ended session takes the page to sign-in with the way back", async ({ context, page }) => {
  const api = await clientIn(page);
  await context.clearCookies();
  // The page may be gone before the call is over.
  await api.evaluate((client) => void client.lists().catch(() => {}));
  await expect(page).toHaveURL((url) => url.pathname + url.search === "/admin/auth/login?redirect=%2Fadmin");
});

test("a page rendered on the server carries no session", async ({ baseURL, context }) => {
  const { csrf } = await signIn(context, baseURL!);
  const html = await (await context.request.get("/admin/auth/nope", { headers: { accept: "text/html" } })).text();
  expect(html).toContain("admin-session");
  expect(html).not.toContain(csrf);
});
