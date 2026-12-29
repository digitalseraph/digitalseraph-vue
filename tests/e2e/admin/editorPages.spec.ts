import AxeBuilder from "@axe-core/playwright";
import type { APIRequestContext, Page } from "@playwright/test";
import { expect, openEditor, publishButton, test } from "./items";

const SLUG = "2099-05-01-e2e-pages";
const TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"];
const PATHS = ["about", "resume", "site", "work/01-jump", `writing/${SLUG}`];

test.beforeEach(async ({ items }) => {
  // With an empty excerpt, so that a message and the reason of a held Publish are on the page.
  await items.createPost(SLUG, "Pages");
});

for (const mode of ["dark", "light"] as const) {
  // One test a page: a scan of a long form takes seconds, and more on a small CI machine.
  for (const path of PATHS) {
    test(`the editor of ${path} has no axe violations in ${mode}`, async ({ page }) => {
      await page.addInitScript((m) => localStorage.setItem("ds-theme", m), mode);
      await openEditor(page, path);
      // The preview is a public page, which has its own axe tests.
      const { violations } = await new AxeBuilder({ page })
        .exclude("iframe")
        .withTags(TAGS)
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
  }

  test(`the open question before a discard has no axe violations in ${mode}`, async ({ items, page }) => {
    await page.addInitScript((m) => localStorage.setItem("ds-theme", m), mode);
    const data = { title: "Pages", date: "2099-01-01", tags: [], excerpt: "x" };
    await items.saveDraft(`writing/${SLUG}`, data, "Text.");
    await items.publish(`writing/${SLUG}`);
    await items.saveDraft(`writing/${SLUG}`, data, "Changed.");
    await openEditor(page, `writing/${SLUG}`);
    await page.getByRole("button", { name: "Discard draft" }).click();
    await expect(page.getByRole("dialog", { name: "Discard the draft?" })).toBeVisible();
    const { violations, passes } = await new AxeBuilder({ page }).exclude("iframe").withTags(TAGS).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    // The dialog itself was looked at, its colours included.
    const seen = passes.find(({ id }) => id === "color-contrast")!.nodes.map((n) => n.target.join(" "));
    expect(seen.some((target) => target.includes("admin-dialog") || target.includes("dialog"))).toBe(true);
  });
}

test("every editor page fits, with Publish in view from top to bottom", async ({ page }) => {
  for (const path of PATHS) {
    await openEditor(page, path);
    for (const width of [1440, 1100, 390]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} at ${width}`).toBe(0);
      for (const top of [0, 1e6]) {
        await page.evaluate((y) => window.scrollTo(0, y), top);
        await expect(publishButton(page), `${path} at ${width}`).toBeInViewport({ ratio: 1 });
        // On a short page too, the bar is at the bottom of the window.
        const bar = (await page.getByRole("group", { name: "Publishing" }).boundingBox())!;
        expect(Math.round(bar.y + bar.height), `${path} at ${width}`).toBe(800);
      }
      expect((await publishButton(page).boundingBox())!.height).toBeGreaterThanOrEqual(32);
    }
  }
});

test("a field that gets the focus is not behind the bars", async ({ page }) => {
  await openEditor(page, "resume");
  await page.setViewportSize({ width: 1100, height: 700 });
  await page.getByLabel("Name").first().focus();
  for (let i = 0; i < 60; i += 1) {
    await page.keyboard.press("Tab");
    const covered = await page.evaluate(() => {
      const { top, bottom } = document.activeElement!.getBoundingClientRect();
      return bottom > document.querySelector(".admin-actions")!.getBoundingClientRect().top || top < document.querySelector(".admin-bar")!.getBoundingClientRect().bottom;
    });
    expect(covered, `after ${i + 1} tabs`).toBe(false);
  }
});

test("an item that does not exist says so, with the way back", async ({ page }) => {
  await page.goto("/admin/work/nope");
  await expect(page.getByRole("alert")).toHaveText("This item does not exist. It may have been deleted.");
  await page.getByRole("link", { name: "Go to the content list" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Content" })).toBeVisible();
});

// zod marks every schema with `_zod`, and CodeMirror names its text `cm-content`. Neither name is shortened by the build.
const ADMIN_CODE = ["_zod", "cm-content", "api/admin"];

/** The code of every script and style that a page's HTML names, or that a browser loads or prefetches for it. */
async function codeOf(page: Page, request: APIRequestContext, path: string): Promise<string> {
  const loaded = new Set<string>();
  const add = (url: string) => {
    const { pathname } = new URL(url, "http://localhost");
    if (/^\/_nuxt\/.+\.(?:js|css)$/.test(pathname)) loaded.add(pathname);
  };
  page.on("request", (req) => add(req.url()));
  await page.goto(path, { waitUntil: "networkidle" });
  // Links in view prefetch the pages they lead to.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForLoadState("networkidle");
  const html = await (await request.get(path, { headers: { accept: "text/html" } })).text();
  for (const [file] of html.matchAll(/\/_nuxt\/[\w./-]+\.(?:js|css)/g)) add(file);
  page.removeAllListeners("request");
  expect(loaded.size).toBeGreaterThan(0);
  return (await Promise.all([...loaded].map(async (file) => (await request.get(file)).text()))).join("\n");
}

test("no public page loads or prefetches the editor, zod or the admin API", async ({ items, page, request }) => {
  await items.saveDraft(`writing/${SLUG}`, { title: "Pages", date: "2099-01-01", tags: [], excerpt: "x" }, "Text.");
  await items.publish(`writing/${SLUG}`);

  // The names are in the files of an editor page, so their absence below means something.
  const editor = await codeOf(page, request, `/admin/writing/${SLUG}`);
  expect(ADMIN_CODE.filter((name) => editor.includes(name))).toEqual(ADMIN_CODE);

  for (const path of ["/", "/about", "/resume", "/work", "/work/01-jump", `/writing/${SLUG}`, "/no-such-page"]) {
    const code = await codeOf(page, request, path);
    expect(ADMIN_CODE.filter((name) => code.includes(name)), path).toEqual([]);
  }
});

test("/admin loads neither the editor nor zod", async ({ page, request }) => {
  const code = await codeOf(page, request, "/admin");
  expect(ADMIN_CODE.filter((name) => code.includes(name))).toEqual(["api/admin"]);
});
