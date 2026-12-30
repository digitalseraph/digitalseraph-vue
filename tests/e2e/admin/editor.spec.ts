import { readFileSync } from "node:fs";
import type { APIRequestContext, Browser, Dialog, Page } from "@playwright/test";
import { expect, openEditor, publishButton, saveState, test } from "./items";

/** The Markdown editor's field. */
const text = (page: Page) => page.locator(".cm-content");
const discardButton = (page: Page) => page.getByRole("button", { name: "Discard draft" });

/** A public read that no cache answers: the Worker never stores a request with an Authorization header. */
const fresh = (request: APIRequestContext, path: string) =>
  request.get(path, { headers: { authorization: "Bearer bypass-the-edge-cache" } });

async function visitorPage(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ baseURL, storageState: undefined });
  await context.route((url) => url.protocol.startsWith("http") && url.hostname !== "localhost", (route) => route.abort());
  await context.setExtraHTTPHeaders({ authorization: "Bearer bypass-the-edge-cache" });
  return { page: await context.newPage(), close: () => context.close() };
}

test("create a post, write, see Saved, publish, and it is live", async ({ baseURL, browser, items, page, request }) => {
  const slug = "2099-04-01-e2e-publish";
  await items.deleteAfter(`writing/${slug}`);
  await page.goto("/admin");
  await page.getByRole("button", { name: "New post" }).click();
  const dialog = page.getByRole("dialog", { name: "New post" });
  await dialog.getByLabel("Title").fill("First words");
  await expect(dialog.getByLabel("Slug")).toHaveValue(/^\d{4}-\d{2}-\d{2}-first-words$/);
  await dialog.getByLabel("Slug").fill(slug);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/writing/${slug}$`));
  await expect(text(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("First words");
  // A new post has no excerpt yet, which is why it cannot be published.
  await expect(page.getByText("Must not be empty")).toBeVisible();
  await expect(publishButton(page)).toBeDisabled();
  await expect(publishButton(page)).toHaveAccessibleDescription("Some fields need a correction before you can publish.");
  await expect(discardButton(page)).toHaveCount(0);

  await page.getByLabel("Title").fill("Final words");
  await page.getByLabel("Excerpt").fill("An e2e post.");
  await text(page).click();
  await page.keyboard.type("## A heading\n\nSome **bold** text.");
  await expect(saveState(page)).toHaveText("Unsaved changes");
  await expect(saveState(page)).toHaveText("Saved");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Final words");

  // A saved draft is on no public page.
  expect((await fresh(request, `/writing/${slug}`)).status()).toBe(404);
  for (const path of ["/feed.xml", "/sitemap.xml", "/api/content/writing"]) {
    expect(await (await fresh(request, path)).text(), path).not.toContain(slug);
  }

  await publishButton(page).click();
  const actions = page.getByRole("group", { name: "Publishing" });
  await expect(actions.getByText(/^Published at \d/)).toBeVisible();
  await expect(publishButton(page)).toHaveAccessibleDescription("There are no changes to publish.");

  const visitor = await visitorPage(browser, baseURL!);
  await visitor.page.goto(`/writing/${slug}`);
  await expect(visitor.page.getByRole("heading", { level: 1 })).toContainText("Final words");
  await expect(visitor.page.locator("h2#a-heading")).toContainText("A heading");
  await visitor.close();
});

test("bold shortcut wraps the selection", async ({ items, page }) => {
  const slug = "2099-04-02-e2e-bold";
  await items.createValidPost(slug, "Bold", "One word here");
  await openEditor(page, `writing/${slug}`);
  await text(page).click();
  await page.keyboard.press("Home");
  for (let i = 0; i < "One ".length; i += 1) await page.keyboard.press("ArrowRight");
  for (let i = 0; i < "word".length; i += 1) await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(text(page)).toHaveText("One **word** here");
  await expect(saveState(page)).toHaveText("Saved");
  expect((await items.get(`writing/${slug}`)).bodyMd).toBe("One **word** here");
});

test("what was typed is saved exactly", async ({ items, page }) => {
  const slug = "2099-04-03-e2e-exact";
  await items.createValidPost(slug, "Exact", "");
  await openEditor(page, `writing/${slug}`);
  await text(page).click();
  await page.keyboard.type("Two spaces  ");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.type("after a tab");
  await page.getByLabel("Excerpt").fill(" Spaces around ");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(saveState(page)).toHaveText("Saved");
  const saved = await items.get(`writing/${slug}`);
  expect(saved.bodyMd).toMatch(/^Two spaces {2}\n[\t ]+after a tab$/);
  expect(saved.data.excerpt).toBe(" Spaces around ");

  const shown = () => page.locator(".cm-line").allTextContents();
  const before = await shown();
  await page.reload();
  await expect(text(page)).toBeVisible();
  expect(await shown()).toEqual(before);
  expect(before.join("\n")).toBe(saved.bodyMd);
  await expect(page.getByLabel("Excerpt")).toHaveValue(" Spaces around ");
});

test("editing the resume adds, reorders and removes an experience bullet with the keyboard only", async ({ items, page }) => {
  const before = await items.get("resume");
  const bulletsOf = async () => ((await items.get("resume")).data.experience as { bullets: string[] }[])[0]!.bullets;
  const bullets = (before.data.experience as { bullets: string[] }[])[0]!.bullets;
  try {
    await openEditor(page, "resume");
    const job = page.getByRole("group", { name: "Experience item 1", exact: true });
    const press = async (name: string, key = "Enter") => {
      await job.getByRole("button", { name, exact: true }).focus();
      await page.keyboard.press(key);
    };
    const last = bullets.length + 1;

    await press("Add bullet");
    await expect(job.getByLabel(`Bullet ${last}`, { exact: true })).toBeFocused();
    await page.keyboard.type("A new bullet");
    await expect(saveState(page)).toHaveText("Saved");
    await expect.poll(bulletsOf).toEqual([...bullets, "A new bullet"]);

    await press(`Move bullet ${last} up`);
    await expect.poll(bulletsOf).toEqual([...bullets.slice(0, -1), "A new bullet", bullets.at(-1)]);
    await press(`Remove bullet ${last - 1}`);
    await expect.poll(bulletsOf).toEqual(bullets);
    await expect(saveState(page)).toHaveText("Saved");
    // Nothing else of the resume has changed on the way through the form.
    expect((await items.get("resume")).data).toEqual(before.data);
  } finally {
    await items.restore("resume", before);
  }
});

test("site settings theme is a select and publishing it changes data-site-theme", async ({ baseURL, browser, items, page }) => {
  const before = await items.get("site");
  const visitor = await visitorPage(browser, baseURL!);
  const siteTheme = async () => {
    await visitor.page.goto("/");
    return visitor.page.locator("html").getAttribute("data-site-theme");
  };
  try {
    expect(await siteTheme()).toBe("departures-board");
    await openEditor(page, "site");
    await page.getByLabel("Site theme").selectOption("living-type");
    await expect(saveState(page)).toHaveText("Saved");
    expect(await siteTheme()).toBe("departures-board");
    await publishButton(page).click();
    await expect(page.getByText(/^Published at \d/)).toBeVisible();
    expect(await siteTheme()).toBe("living-type");
  } finally {
    await items.restore("site", before);
    await visitor.close();
  }
  expect((await items.get("site")).data).toEqual(before.data);
});

test("visitors choose only from the themes that are ticked", async ({ baseURL, browser, items, page }) => {
  const before = await items.get("site");
  const visitor = await visitorPage(browser, baseURL!);
  const publish = async () => {
    await expect(saveState(page)).toHaveText("Saved");
    await publishButton(page).click();
    await expect(page.getByText(/^Published at \d/)).toBeVisible();
  };
  const visit = async () => {
    await visitor.page.goto("/");
    await expect(visitor.page.locator("html[data-hydrated]")).toBeAttached();
  };
  const active = visitor.page.locator("html");
  try {
    await visit();
    await visitor.page.getByRole("button", { name: "Theme" }).click();
    await visitor.page.getByRole("menuitemradio", { name: "Query" }).click();
    await expect(active).toHaveAttribute("data-theme-name", "query");

    await openEditor(page, "site");
    const boxes = page.getByRole("group", { name: "Themes visitors can choose" }).getByRole("checkbox");
    for (const box of await boxes.all()) await expect(box).toBeChecked();
    for (const box of await boxes.all()) if ((await box.locator("..").innerText()).trim() !== "Portrait") await box.uncheck();
    await publish();

    // The stored theme is gone, and the site theme is on offer without a tick.
    await visit();
    await expect(active).toHaveAttribute("data-theme-name", "departures-board");
    await visitor.page.getByRole("button", { name: "Theme" }).click();
    await expect(visitor.page.getByRole("menuitemradio")).toHaveText([/Departures board/, /Portrait/, /Use site default/]);

    await page.getByRole("checkbox", { name: "Portrait" }).uncheck();
    await publish();
    await visit();
    await expect(visitor.page.getByRole("button", { name: "Theme" })).toHaveCount(0);
  } finally {
    await items.restore("site", before);
    await visitor.close();
  }
});

test("a stale tab shows Changed elsewhere - reload", async ({ context, items, page }) => {
  const slug = "2099-04-04-e2e-stale";
  await items.createValidPost(slug, "Two tabs");
  const other = await context.newPage();
  await openEditor(page, `writing/${slug}`);
  await openEditor(other, `writing/${slug}`);
  await other.getByLabel("Title").fill("From the other tab");
  await expect(saveState(other)).toHaveText("Saved");

  await page.getByLabel("Title").fill("From this tab");
  await expect(saveState(page)).toHaveText("Changed elsewhere - reload");
  await expect(publishButton(page)).toBeDisabled();
  await expect(page.getByLabel("Title")).toHaveValue("From this tab");
  expect((await items.get(`writing/${slug}`)).data.title).toBe("From the other tab");
});

test("pasting an image inserts a /media link", async ({ items, page }) => {
  const slug = "2099-04-05-e2e-paste";
  await items.createValidPost(slug, "Paste", "");
  await openEditor(page, `writing/${slug}`);
  const paste = (bytes: number[], name: string) =>
    text(page).evaluate(
      (target, file) => {
        const clipboardData = new DataTransfer();
        clipboardData.items.add(new File([new Uint8Array(file.bytes)], file.name, { type: "image/png" }));
        target.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
      },
      { bytes, name },
    );
  const errors = page.locator(".admin-upload-errors");

  await paste([1, 2, 3], "broken.png");
  await expect(errors).toContainText('"broken.png"');
  await expect(page.getByText("Uploads finished")).toBeVisible();
  // The later upload succeeds, so the error goes.
  await paste([...readFileSync("tests/e2e/fixtures/pixel.png")], "shot.png");
  await expect(text(page)).toHaveText(/!\[shot\]\(\/media\/[\w-]+\.png\)/);
  await expect(errors).toHaveCount(0);
  await expect(saveState(page)).toHaveText("Saved");
  expect((await items.get(`writing/${slug}`)).bodyMd).toMatch(/^!\[shot\]\(\/media\/[\w-]+\.png\)$/);
  await expect(publishButton(page)).toBeEnabled();
});

test("discarding asks first, then brings the published version back without a way to undo it", async ({ items, page }) => {
  const slug = "2099-04-06-e2e-discard";
  await items.createValidPost(slug, "Discard", "Published text");
  await items.publish(`writing/${slug}`);
  await openEditor(page, `writing/${slug}`);
  await expect(discardButton(page)).toHaveCount(0);
  await text(page).click();
  await page.keyboard.type("Draft: ");
  await expect(discardButton(page)).toBeVisible();

  await discardButton(page).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Discard the draft?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(discardButton(page)).toBeFocused();
  expect((await items.get(`writing/${slug}`)).hasDraft).toBe(true);

  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Draft discarded")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(text(page)).toHaveText("Published text");
  expect((await items.get(`writing/${slug}`)).hasDraft).toBe(false);
  await text(page).click();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(text(page)).toHaveText("Published text");
  await expect(saveState(page)).toHaveText("Saved");
});

test("an edit that cannot be saved is not lost by a link, the Back button or a sign-out", async ({ context, items, page }) => {
  const slug = "2099-04-07-e2e-leave";
  await items.createValidPost(slug, "Leave");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: "Content" })).toBeVisible();
  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Resume" }).click();
  await expect(saveState(page)).toHaveText("Saved");
  // Inside the app, so that Back is a route change and not a page load.
  await page.evaluate((path) => {
    const { $router } = (window as unknown as { useNuxtApp: () => { $router: { push(to: string): void } } }).useNuxtApp();
    $router.push(path);
  }, `/admin/writing/${slug}`);
  await expect(text(page)).toBeVisible();

  await context.route("**/api/admin/draft/**", (route) => route.abort());
  await page.getByLabel("Title").fill("Only here");
  await expect(saveState(page)).toHaveText("Save failed");
  const questions: string[] = [];
  const refuse = (dialog: Dialog) => {
    questions.push(dialog.message());
    void dialog.dismiss();
  };
  page.on("dialog", refuse);
  for (const leave of [
    () => page.getByRole("link", { name: "About" }).click(),
    () => page.goBack(),
    () => page.getByRole("button", { name: "Sign out" }).click(),
  ]) {
    const asked = questions.length;
    await leave();
    await expect.poll(() => questions.length).toBe(asked + 1);
    await expect(page).toHaveURL(new RegExp(`/admin/writing/${slug}$`));
    await expect(page.getByLabel("Title")).toHaveValue("Only here");
  }
  expect(new Set(questions)).toEqual(new Set(["Your last changes are not saved. Leave without them?"]));
  expect((await context.request.get("/api/admin/session")).status()).toBe(200);

  // Once it can be saved again, the page goes without a question.
  await context.unroute("**/api/admin/draft/**");
  await page.getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL(/\/admin\/about$/);
  expect(questions).toHaveLength(3);
  expect((await items.get(`writing/${slug}`)).data.title).toBe("Only here");
});

test("a save whose answer is lost is no conflict", async ({ items, page }) => {
  const slug = "2099-04-08-e2e-lost";
  await items.createValidPost(slug, "Lost");
  await openEditor(page, `writing/${slug}`);
  let isLost = false;
  await page.route("**/api/admin/draft/**", async (route) => {
    if (isLost) return route.continue();
    isLost = true;
    await route.fetch();
    return route.abort();
  });
  await page.getByLabel("Title").fill("Stored, but not answered");
  await expect(saveState(page)).toHaveText("Save failed");
  await page.getByLabel("Title").fill("The next title");
  await expect(saveState(page)).toHaveText("Saved");
  expect((await items.get(`writing/${slug}`)).data.title).toBe("The next title");
});
