import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import type { AdminListItem, AdminLists } from "../../../shared/types/admin";
import { expect, openEditor, saveState, test } from "./items";

/** The Worker neither stores nor reuses an answer to a request with an Authorization header. */
const PAST_THE_CACHE = { authorization: "Bearer bypass-the-edge-cache" };
const TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"];
const section = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const row = (page: Page, title: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("link", { name: title, exact: true }) });

async function openLists(page: Page, hash = ""): Promise<void> {
  await page.goto(`/admin${hash}`);
  await expect(section(page, "Work").getByRole("listitem").first()).toBeVisible();
}
async function openDialog(page: Page, name: "New post" | "New project") {
  await page.getByRole("button", { name }).click();
  const dialog = page.getByRole("dialog", { name });
  await expect(dialog.getByLabel("Title")).toBeFocused();
  return dialog;
}
async function confirmDelete(page: Page, slug: string): Promise<void> {
  await page.getByRole("button", { name: "Delete" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Delete" })).toBeDisabled();
  await dialog.getByLabel(`Type ${slug} to confirm`).fill(slug);
  await dialog.getByRole("button", { name: "Delete" }).click();
}
const overflowOf = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

test("the lists show every item with its status and its date as stored", async ({ items, page, request }) => {
  const data = { title: "Lists published", date: "2099-07-01", tags: [], excerpt: "x" };
  await items.createPost("2099-07-02-e2e-draft", "Lists draft");
  await items.createValidPost("2099-07-01-e2e-published", "Lists published");
  await items.saveDraft("writing/2099-07-01-e2e-published", data);
  await items.publish("writing/2099-07-01-e2e-published");
  await openLists(page);
  await expect(row(page, "Lists draft")).toContainText("Draft");
  await expect(row(page, "Lists published")).toHaveText(/^Lists publishedPublished2099-07-01$/);

  // Coming back from an editor loads them again.
  await page.getByRole("link", { name: "Lists published", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/writing\/2099-07-01-e2e-published$/);
  await page.getByLabel("Title").fill("Lists changed");
  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Writing" }).click();
  await expect(row(page, "Lists changed")).toHaveText(/^Lists changedPublished, with changes2099-07-01$/);

  const lists = (await (await page.context().request.get("/api/admin/items")).json()) as AdminLists;
  const links = await section(page, "Work").getByRole("listitem").getByRole("link").allTextContents();
  expect(links).toEqual(lists.work.map(({ title }) => title));

  // None of what was not published is public.
  const answer = await request.get("/api/content/writing", { headers: PAST_THE_CACHE });
  const posts = await answer.text();
  expect(posts).toContain("Lists published");
  for (const text of ["2099-07-02-e2e-draft", "Lists draft", "Lists changed"]) expect(posts, text).not.toContain(text);
});

test.describe("a section link", () => {
  const many = (name: string): AdminListItem[] =>
    Array.from({ length: 40 }, (_, i) => ({
      slug: `${name}-${i}`, title: `${name} ${i}`, status: "published", hasDraft: false, date: "2099", draftUpdatedAt: null, publishedAt: 1,
    }));

  test.use({ viewport: { width: 390, height: 300 } });

  /** Opens /admin with the lists held back until the returned function runs. */
  async function openHeldBack(page: Page, hash = "#writing"): Promise<() => void> {
    let arrive!: () => void;
    const arrived = new Promise<void>((resolve) => (arrive = resolve));
    await page.route("**/api/admin/items", async (route) => {
      await arrived;
      await route.fulfill({ json: { work: many("work"), writing: many("writing") } });
    });
    await page.goto(`/admin${hash}`);
    await expect(page.getByText("Loading the lists")).toBeVisible();
    return arrive;
  }
  const headingTop = async (page: Page) => (await page.getByRole("heading", { name: "Writing" }).boundingBox())!.y;

  test("lands on its heading once the lists are there", async ({ page }) => {
    (await openHeldBack(page))();
    await expect(row(page, "work 39")).toHaveCount(1);
    await expect.poll(() => headingTop(page)).toBeLessThan(40);
    expect(await headingTop(page)).toBeGreaterThanOrEqual(-1);
  });

  test("lands there too when it is pressed at the end of a page that still loads", async ({ page }) => {
    // From this width on, the bar with the links stays in view. So high that the page ends before the heading is at the top.
    await page.setViewportSize({ width: 1100, height: 550 });
    const arrive = await openHeldBack(page, "");
    await page.mouse.move(500, 300);
    await page.mouse.wheel(0, 1000);
    await expect.poll(() => scrollY(page)).toBeGreaterThan(20);
    const end = await scrollY(page);
    await page.getByRole("link", { name: "Writing", exact: true }).click();
    await expect(page).toHaveURL(/#writing$/);
    // It cannot go further down yet.
    expect(await scrollY(page)).toBe(end);
    arrive();
    await expect(row(page, "work 39")).toHaveCount(1);
    await expect.poll(() => headingTop(page)).toBeLessThan(110);
    expect(await headingTop(page)).toBeGreaterThan(48);
  });

  test("leaves a page alone that the author has scrolled meanwhile", async ({ page }) => {
    const arrive = await openHeldBack(page);
    await page.mouse.wheel(0, 1000);
    await expect.poll(() => scrollY(page)).toBeGreaterThan(50);
    await page.mouse.wheel(0, -1000);
    await expect.poll(() => scrollY(page)).toBe(0);
    await page.mouse.wheel(0, 20);
    await expect.poll(() => scrollY(page)).toBe(20);
    arrive();
    await expect(row(page, "work 39")).toHaveCount(1);
    await page.waitForTimeout(300);
    expect(await scrollY(page)).toBe(20);
  });
});

test("the lists can be loaded again after a failure", async ({ page }) => {
  await page.route("**/api/admin/items", (route) => route.abort());
  await page.goto("/admin");
  await expect(page.getByRole("alert")).toHaveText("The lists did not load. Check the connection, then try again.");
  await expect(section(page, "Pages").getByRole("link")).toHaveCount(3);
  await page.unroute("**/api/admin/items");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(section(page, "Work").getByRole("listitem").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("the keyboard alone creates an item", async ({ items, page }) => {
  const slug = "e2e-keyboard-project";
  await items.deleteAfter(`work/${slug}`);
  await openLists(page);
  const opener = page.getByRole("button", { name: "New project" });
  for (let i = 0; i < 15 && !(await opener.evaluate((button) => button === document.activeElement)); i += 1) {
    await page.keyboard.press("Tab");
  }
  await expect(opener).toBeFocused();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "New project" });
  await expect(dialog.getByLabel("Title")).toBeFocused();
  await page.keyboard.press("Escape");
  // The element, not its role: the browser hides a dialog some milliseconds before it says that it is closed.
  await expect(page.locator("dialog")).toHaveCount(0);
  await expect(opener).toBeFocused();

  await page.keyboard.press("Enter");
  await page.keyboard.type("E2E keyboard: project!");
  await page.keyboard.press("Tab");
  await expect(dialog.getByLabel("Slug")).toBeFocused();
  await expect(dialog.getByLabel("Slug")).toHaveValue(slug);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/admin/work/${slug}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("E2E keyboard: project!");
  expect(await items.get(`work/${slug}`)).toMatchObject({ status: "draft", neverPublished: true });
});

test("a taken slug is said at its field, and what was typed stays", async ({ items, page }) => {
  const slug = "2099-07-03-e2e-taken";
  await items.createPost(slug, "First");
  await openLists(page);
  const dialog = await openDialog(page, "New post");
  await dialog.getByLabel("Title").fill("Second");
  await dialog.getByLabel("Slug").fill(slug);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog.getByLabel("Slug")).toHaveAccessibleDescription(/^That slug is taken/);
  await expect(dialog.getByLabel("Title")).toHaveValue("Second");
  await expect(dialog.getByLabel("Slug")).toHaveValue(slug);
  expect((await items.get(`writing/${slug}`)).data.title).toBe("First");
});

test("a create without an answer leaves a way to the item", async ({ items, page }) => {
  const slug = "2099-07-04-e2e-unanswered";
  await items.deleteAfter(`writing/${slug}`);
  await openLists(page);
  const dialog = await openDialog(page, "New post");
  await page.route(`**/api/admin/items/writing/${slug}`, async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await dialog.getByLabel("Title").fill("Unanswered");
  await dialog.getByLabel("Slug").fill(slug);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog.getByRole("alert")).toContainText("The item may or may not be created");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog.getByLabel("Slug")).toHaveAccessibleDescription(/^That slug is taken/);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(row(page, "Unanswered")).toBeVisible();
});

test.describe("in New York, late in the evening", () => {
  test.use({ timezoneId: "America/New_York" });

  test("a post gets the author's own date, and the list does not move a date by a day", async ({ items, page }) => {
    await items.createValidPost("2099-07-05-e2e-date", "Own date");
    await page.clock.setFixedTime("2026-03-02T03:30:00Z");
    await openLists(page);
    await expect(row(page, "Own date")).toContainText("2099-01-01");
    const dialog = await openDialog(page, "New post");
    await dialog.getByLabel("Title").fill("Late");
    await expect(dialog.getByLabel("Slug")).toHaveValue("2026-03-01-late");
  });

  for (const [name, path, data] of [
    ["New post", "writing/2029-12-31-e2e-new-year", { date: "2029-12-31" }],
    ["New project", "work/e2e-new-year", { year: 2029 }],
  ] as const) {
    test(`${name} on 31 December gives an item of that day`, async ({ items, page }) => {
      await items.deleteAfter(path);
      await page.clock.setFixedTime("2030-01-01T03:30:00Z");
      await openLists(page);
      const dialog = await openDialog(page, name);
      await dialog.getByLabel("Title").fill("E2E new year");
      await dialog.getByRole("button", { name: "Create" }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/${path}$`));
      expect((await items.get(path)).data).toMatchObject({ title: "E2E new year", ...data });
    });
  }
});

test("deleting a published post takes its public page away, and says that the cache was not cleared", async ({ items, page, request }) => {
  const slug = "2099-07-06-e2e-delete";
  await items.createValidPost(slug, "Delete me");
  await items.publish(`writing/${slug}`);
  const publicStatus = async () => (await request.get(`/writing/${slug}`, { headers: PAST_THE_CACHE })).status();
  expect(await publicStatus()).toBe(200);
  await openEditor(page, `writing/${slug}`);
  await confirmDelete(page, slug);

  await expect(page).toHaveURL(/\/admin$/);
  await expect(section(page, "Writing").getByRole("listitem").first()).toBeVisible();
  await expect(row(page, "Delete me")).toHaveCount(0);
  expect(await publicStatus()).toBe(404);

  // The e2e server has no purge token, so the warning stays, on every page, until the page is loaded again.
  const warning = page.getByText("Deleted, but the cache was not cleared: visitors may see the old page");
  await expect(warning).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear the cache" })).toHaveCount(1);
  await page.getByRole("button", { name: "Clear the cache again" }).click();
  await expect(page.getByText("The cache is still not cleared.")).toBeVisible();
  await section(page, "Pages").getByRole("link", { name: "Resume" }).click();
  await expect(saveState(page)).toHaveText("Saved");
  await expect(warning).toHaveCount(1);
  await expect(warning).toBeVisible();
  await page.reload();
  await expect(saveState(page)).toHaveText("Saved");
  await expect(warning).toHaveCount(0);
});

test("the cache can be cleared at any time, and the page says how it went", async ({ page }) => {
  await openLists(page);
  const cache = section(page, "Cache");
  await expect(cache).toContainText("when visitors still see an old page");
  const button = cache.getByRole("button", { name: "Clear the cache", exact: true });
  await button.click();
  // The e2e server has no purge token.
  await expect(cache.getByRole("status")).toHaveText("The cache was not cleared. Try again later, or see the admin runbook.");
  await expect(button).toBeFocused();
  await page.route("**/api/admin/purge", (route) => route.fulfill({ json: { purge: "ok" } }));
  await button.click();
  await expect(cache.getByRole("status")).toHaveText("The cache is cleared. Visitors see the current pages.");
});

test("deleting with an edit that is not saved asks nothing on the way back", async ({ items, page }) => {
  const slug = "2099-07-07-e2e-unsaved";
  await items.createValidPost(slug, "Unsaved");
  await openEditor(page, `writing/${slug}`);
  const questions: string[] = [];
  page.on("dialog", (dialog) => {
    questions.push(dialog.type());
    void dialog.accept();
  });
  await page.route("**/api/admin/draft/**", (route) => route.abort());
  await page.getByLabel("Title").fill("Not saved");
  await expect(saveState(page)).toHaveText("Save failed");
  await confirmDelete(page, slug);
  await expect(page.getByRole("heading", { level: 1, name: "Content" })).toBeVisible();
  await expect(section(page, "Work").getByRole("listitem").first()).toBeVisible();
  // The browser's own question would come here.
  await page.reload();
  await expect(section(page, "Work").getByRole("listitem").first()).toBeVisible();
  expect(questions).toEqual([]);
  await expect(row(page, "Unsaved")).toHaveCount(0);
});

test("an ended session takes the page to sign-in with the way back", async ({ context, page }) => {
  await openEditor(page, "resume");
  await context.clearCookies();
  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Writing" }).click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === "/admin/auth/login?redirect=%2Fadmin");
});

const LONG_SLUG = `2099-07-08-e2e-${"long".repeat(21)}`.slice(0, 100);

test("a very long title and slug fit, in the list and in both dialogs", async ({ items, page }) => {
  const title = "Donaudampfschifffahrtsgesellschaft".repeat(5);
  await items.createPost(LONG_SLUG, title);
  for (const width of [390, 1100, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await openLists(page);
    await expect(row(page, title)).toBeVisible();
    expect(await overflowOf(page), `the list at ${width}`).toBe(0);
    for (const target of await page.locator("main").locator("a, button").all()) {
      const box = (await target.boundingBox())!;
      expect(box.height, `${await target.textContent()} at ${width}`).toBeGreaterThanOrEqual(32);
    }
    const dialog = await openDialog(page, "New post");
    await dialog.getByLabel("Title").fill("x".repeat(201));
    await dialog.getByLabel("Slug").fill("Not a slug");
    await dialog.getByRole("button", { name: "Create" }).click();
    expect(await overflowOf(page), `the open dialog at ${width}`).toBe(0);
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth), `the dialog at ${width}`).toBe(0);

    await openEditor(page, `writing/${LONG_SLUG}`);
    await page.getByRole("button", { name: "Delete" }).click();
    expect(await overflowOf(page), `the editor at ${width}`).toBe(0);
    const fits = await page.getByRole("dialog").evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(fits, `the question at ${width}`).toBe(0);
  }
});

for (const mode of ["dark", "light"] as const) {
  test(`the lists and their dialogs have no axe violations in ${mode}`, async ({ items, page }) => {
    const slug = "2099-07-09-e2e-axe";
    await items.createPost(slug, "Axe");
    await page.addInitScript((m) => localStorage.setItem("ds-theme", m), mode);
    async function expectNone(at: string): Promise<void> {
      const { violations } = await new AxeBuilder({ page }).exclude("iframe").withTags(TAGS).analyze();
      expect(violations.map((v) => `${at}: ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    }
    await openLists(page);
    await expectNone("lists");
    await page.getByRole("button", { name: "Clear the cache", exact: true }).click();
    await expect(page.getByText("The cache was not cleared.")).toBeVisible();
    await expectNone("cache not cleared");
    const dialog = await openDialog(page, "New post");
    await expectNone("dialog");
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(dialog.getByText("Enter a title.")).toBeVisible();
    await expectNone("dialog with errors");

    await page.route("**/api/admin/items", (route) => route.abort());
    await page.goto("/admin");
    await expect(page.getByRole("alert")).toBeVisible();
    await expectNone("failed lists");

    await openEditor(page, `writing/${slug}`);
    await page.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("dialog", { name: "Delete this post?" })).toBeVisible();
    await expectNone("delete");
    await page.getByRole("dialog").getByRole("textbox").fill(slug);
    await expect(page.getByRole("dialog").getByRole("button", { name: "Delete" })).toBeEnabled();
    await expectNone("delete, typed");
  });
}
