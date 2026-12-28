import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page, type Response } from "@playwright/test";
import { signIn } from "./session";

const THEME_FAILSAFE_MS = 1500;

test.use({
  // A visitor who picked another theme on the public site.
  storageState: async ({ baseURL }, use) => {
    await use({ cookies: [], origins: [{ origin: baseURL!, localStorage: [{ name: "ds-theme-name", value: "living-type" }] }] });
  },
});

test.beforeEach(async ({ baseURL, context }) => {
  // Nothing may leave this machine, a sign-in redirect to GitHub included.
  await context.route((url) => url.hostname !== "localhost", (route) => route.abort());
  await signIn(context, baseURL!);
});

/** Without the head script's failsafe timer, only the shell itself can show the page. */
const withoutFailsafe = (page: Page) =>
  page.addInitScript((failsafe) => {
    const setTimeoutBefore = window.setTimeout;
    window.setTimeout = ((fn: TimerHandler, ms?: number, ...args: unknown[]) =>
      ms === failsafe ? 0 : setTimeoutBefore(fn, ms, ...args)) as typeof window.setTimeout;
  }, THEME_FAILSAFE_MS);

async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

async function openAdmin(page: Page, path = "/admin") {
  await page.goto(path);
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
}

test("/admin is visible within 500 ms with a stored living-type theme", async ({ page }) => {
  await withoutFailsafe(page);
  await page.goto("/admin");
  await expect(page.locator("html")).not.toHaveClass(/theme-pending/, { timeout: 500 });
  await expect(page.locator("#__nuxt")).toBeVisible({ timeout: 500 });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 500 });
  // The stored public theme is neither applied nor changed.
  await expect(page.locator("html")).not.toHaveAttribute("data-theme-name");
  expect(await page.evaluate(() => localStorage.getItem("ds-theme-name"))).toBe("living-type");
});

for (const mode of ["dark", "light"] as const) {
  test(`/admin has no axe violations in ${mode}`, async ({ page }) => {
    await page.addInitScript((m) => localStorage.setItem("ds-theme", m), mode);
    await openAdmin(page);
    await expect(page.getByRole("button", { name: `Switch to ${mode === "dark" ? "light" : "dark"} mode` })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test(`the admin error page has no axe violations in ${mode}`, async ({ page }) => {
    await page.addInitScript((m) => localStorage.setItem("ds-theme", m), mode);
    await openAdmin(page, "/admin/nope");
    await expect(page.getByRole("heading", { level: 1, name: "Page not found", exact: true })).toBeVisible();
    await expectNoAxeViolations(page);
  });
}

test("/admin loads no public page data and no theme layout", async ({ page }) => {
  const contentReads: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname.startsWith("/api/content/")) contentReads.push(req.url());
  });
  await openAdmin(page);
  expect(contentReads).toEqual([]);
  await expect(page.getByRole("banner")).toHaveCount(1);
  await expect(page.getByRole("contentinfo")).toHaveCount(0);
  await expect(page).toHaveTitle("Admin - digitalseraph");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
});

test("the first Tab reaches the skip link, which moves focus to the page", async ({ page }) => {
  await openAdmin(page);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Enter");
  await expect(page.locator("#admin-main")).toBeFocused();
});

test("the bar fits, and its targets are at least 32px tall, at every width", async ({ page }) => {
  await openAdmin(page);
  for (const width of [1440, 1100, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `overflow at ${width}`).toBe(0);
    const targets = await page.getByRole("banner").locator("a, button").all();
    expect(targets).toHaveLength(8);
    for (const target of targets) {
      const box = (await target.boundingBox())!;
      expect(box.height, `${await target.textContent()} at ${width}`).toBeGreaterThanOrEqual(32);
      expect(box.width, `${await target.textContent()} at ${width}`).toBeGreaterThanOrEqual(32);
    }
  }
});

test("Sign out ends the session and leaves for the public site", async ({ context, page }) => {
  await openAdmin(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
  // The public site starts in full, theme included: this was a page load, not a client navigation.
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "living-type");
  expect((await context.request.get("/api/admin/session")).status()).toBe(401);
});

test("an unknown admin URL shows the admin's own error page within 500 ms", async ({ page }) => {
  await withoutFailsafe(page);
  await page.goto("/admin/nope");
  await expect(page.getByRole("banner").getByRole("button", { name: "Sign out" })).toBeVisible({ timeout: 500 });
  await expect(page.getByRole("heading", { level: 1, name: "Page not found", exact: true })).toBeVisible();
  await expect(page.getByText("No such file or directory")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-theme-name");
});

// Nuxt's route is still "/" at this point: it only follows once the page's script has loaded.
test("a page that fails while the admin opens shows the admin's error page", async ({ page }) => {
  const isPageScript = async (response: Response) =>
    response.url().endsWith(".js") && /["'`]Content["'`]/.test(await response.text());
  const [pageScript] = await Promise.all([page.waitForResponse(isPageScript), page.goto("/admin")]);
  await page.route(pageScript.url(), (route) =>
    route.fulfill({ contentType: "text/javascript", body: 'throw new Error("secret detail");' }),
  );
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: "This page did not load" })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.getByText("secret detail")).toHaveCount(0);
});

test("the admin error page leads back into the admin", async ({ page }) => {
  await openAdmin(page, "/admin/nope");
  await page.getByRole("link", { name: "Go to the content list" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/admin");
  await expect(page.getByRole("heading", { level: 1, name: "Content" })).toBeVisible();
});

test("the bar works on the admin error page", async ({ page }) => {
  const sections = page.getByRole("navigation", { name: "Sections" });
  await openAdmin(page, "/admin/nope");
  await sections.getByRole("link", { name: "Writing" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Content" })).toBeVisible();
  await expect(sections.locator("[aria-current]")).toHaveText("Writing");
});

test("leaving the admin error page starts the public site in the stored theme and mode", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ds-theme", "light"));
  await openAdmin(page, "/admin/nope");
  await page.getByRole("link", { name: "digitalseraph" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme-name", "living-type");
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(html).not.toHaveAttribute("data-admin");
});

// This one is rendered on the server, so the browser must build the same page from it.
test("the 404 under /admin/auth is the admin's error page and hydrates without a mismatch", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (/hydration/i.test(msg.text())) errors.push(msg.text());
  });
  const res = await page.goto("/admin/auth/nope");
  expect(res!.status()).toBe(404);
  const html = await res!.text();
  expect(html).toContain('class="admin-bar"');
  expect(html).not.toContain("data-theme-name=");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await expect(page.getByRole("heading", { level: 1, name: "Page not found", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the public error page is still the theme's", async ({ page }) => {
  await page.goto("/wrk");
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "living-type");
  await expect(page.locator("html")).not.toHaveAttribute("data-admin");
  await expect(page.locator(".admin-bar")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the public home page is unchanged", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).not.toContain("data-admin");
  expect(html).not.toContain("--admin-");
  const stylesheets = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>/g)].map(([tag]) => /href="([^"]+)"/.exec(tag)![1]!);
  expect(stylesheets.length).toBeGreaterThan(0);
  for (const href of stylesheets) {
    expect(await (await request.get(href)).text(), href).not.toContain("--admin-");
  }
});

// error.vue is loaded on every page, so what it imports on demand would be prefetched on every page.
for (const path of ["/", "/wrk"]) {
  test(`${path} neither loads nor prefetches the admin's files`, async ({ request }) => {
    const html = await (await request.get(path, { headers: { accept: "text/html" } })).text();
    const files = [...new Set(html.match(/\/_nuxt\/[\w.-]+\.(?:js|css)/g))];
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(await (await request.get(file)).text(), file).not.toMatch(/admin-(?:bar|main|error)/);
    }
  });
}
