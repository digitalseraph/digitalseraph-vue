import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";
import type { EditableItem, SaveDraftResult } from "../../../shared/types/admin";
import { signIn } from "./session";

/** Reads and writes items through the API, to prepare a test and to put things back after it. */
function itemsApi({ request }: BrowserContext, csrf: string, origin: string) {
  const headers = { "x-csrf-token": csrf, origin };
  const paths: string[] = [];

  const get = async (path: string): Promise<EditableItem> => (await request.get(`/api/admin/items/${path}`)).json();
  const remove = (path: string) => request.delete(`/api/admin/items/${path}`, { headers });

  /** For an item that the test creates in the page: it is deleted after the test, also when that fails half way. */
  async function deleteAfter(path: string): Promise<void> {
    // Left behind when an earlier run stopped.
    await remove(path);
    paths.push(path);
  }

  async function saveDraft(path: string, data: Record<string, unknown>, bodyMd?: string): Promise<EditableItem> {
    const { draftUpdatedAt, publishedAt } = await get(path);
    const saved = await request.put(`/api/admin/draft/${path}`, {
      headers,
      data: { data, bodyMd, base: draftUpdatedAt, basePublishedAt: publishedAt },
    });
    expect(((await saved.json()) as SaveDraftResult).ok).toBe(true);
    return get(path);
  }
  async function publish(path: string): Promise<EditableItem> {
    const { draftUpdatedAt: draft } = await get(path);
    const res = await request.post(`/api/admin/publish/${path}`, { headers, data: { base: draft } });
    expect(res.status()).toBe(200);
    return get(path);
  }

  return {
    get,
    saveDraft,
    publish,
    remove,
    deleteAfter,
    /** A new post as the admin creates it, with an empty excerpt. It is deleted after the test. */
    async createPost(slug: string, title: string): Promise<void> {
      await deleteAfter(`writing/${slug}`);
      expect((await request.post(`/api/admin/items/writing/${slug}`, { headers, data: { title } })).status()).toBe(201);
    },
    /** A post with valid fields. */
    async createValidPost(slug: string, title: string, bodyMd = "Text."): Promise<void> {
      await this.createPost(slug, title);
      await saveDraft(`writing/${slug}`, { title, date: "2099-01-01", tags: [], excerpt: "An e2e post." }, bodyMd);
    },
    /** Puts back what an item had published before a test. */
    async restore(path: string, before: EditableItem): Promise<void> {
      const now = await get(path);
      if (now.publishedAt !== before.publishedAt) {
        await saveDraft(path, before.data, before.bodyMd ?? undefined);
        await publish(path);
      } else if (now.hasDraft) {
        await request.delete(`/api/admin/draft/${path}?base=${now.draftUpdatedAt}`, { headers });
      }
    },
    async removeAll(): Promise<void> {
      for (const path of paths) await remove(path);
    },
  };
}

/** A signed-in context that reaches no other host, and `items` to prepare content. */
export const test = base.extend<{ items: ReturnType<typeof itemsApi> }>({
  items: [
    async ({ baseURL, context }, use) => {
      const isElsewhere = (url: URL) => url.protocol.startsWith("http") && url.hostname !== "localhost";
      await context.route(isElsewhere, (route) => route.abort());
      // Sign-in answers with a redirect to GitHub, and a route does not see the hops of a redirect.
      await context.route("**/admin/auth/login*", (route) => route.fulfill({ contentType: "text/html", body: "Sign-in" }));
      const { csrf } = await signIn(context, baseURL!);
      const items = itemsApi(context, csrf, baseURL!);
      await use(items);
      await items.removeAll();
    },
    { auto: true },
  ],
});

export const saveState = (page: Page) => page.getByRole("banner").getByRole("status");
export const publishButton = (page: Page) => page.getByRole("button", { name: "Publish", exact: true });

/** Opens an editor and waits until all of it is there. */
export async function openEditor(page: Page, path: string): Promise<void> {
  await page.goto(`/admin/${path}`);
  await expect(saveState(page)).toHaveText("Saved");
  if (!/^(?:site|resume)$/.test(path)) await expect(page.locator(".cm-content")).toBeVisible();
}

export { expect };
