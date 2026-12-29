import { test, expect } from "@playwright/test";

test("homepage loads with hero and nav", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("nav").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("miller");
});

test("nav routes to about", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "about", exact: true }).click();
  await expect(page).toHaveURL(/\/about/);
  await expect(page.getByRole("heading", { name: "about" })).toBeVisible();
});

test("command palette opens with ctrl+k and routes", async ({ page }) => {
  await page.goto("/");
  // Ctrl+K belongs to the default theme, which can swap in some time after hydration.
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "default");
  await page.keyboard.press("Control+K");
  await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
  await page.getByRole("combobox").fill("work");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/work/);
});

test("theme toggle flips data-theme and persists", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await expect(html).not.toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: /switch to light mode/i }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
});

test("home hides the writing section when there are no published posts", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "recent writing" })).toHaveCount(0);
});

test("writing index shows an empty state", async ({ page }) => {
  await page.goto("/writing");
  await expect(page.getByRole("heading", { name: "writing" })).toBeVisible();
  await expect(page.getByText("No posts yet.")).toBeVisible();
});

test("work detail page renders", async ({ page }) => {
  await page.goto("/work/01-jump");
  await expect(page.getByRole("heading", { name: "Jump" })).toBeVisible();
});

// Re-enable once a published post exists (drafts are not in the static build).
test.fixme("writing post renders meta, prose, and nav", async ({ page }) => {
  await page.goto("/writing/2026-03-12-first-post");

  // Accent kicker
  await expect(page.getByText("$ writing/")).toBeVisible();

  // Date + reading time line
  await expect(page.getByText(/min read/)).toBeVisible();

  // Title
  await expect(
    page.getByRole("heading", { level: 1, name: /On craft/i })
  ).toBeVisible();

  // Prose container (from @tailwindcss/typography + our overrides)
  await expect(page.locator("article .prose")).toBeVisible();
});

test.describe("light OS preference, nothing stored", () => {
  test.use({ colorScheme: "light" });

  test("head script alone sets light, before any app JS loads", async ({ page }) => {
    // With the bundle blocked, only the inline head script can set data-theme.
    await page.route("**/_nuxt/**", (route) => route.abort());
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("stays light after hydration", async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem("ds-theme"));
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });
});

test("404 suggestion link goes to the suggestion", async ({ page }) => {
  await page.goto("/wrk");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await page.getByRole("link", { name: /→ \/work/ }).first().click();
  await expect(page).toHaveURL(/\/work$/);
});

test("draft post URL is a 404", async ({ page }) => {
  await page.goto("/writing/2026-03-12-first-post");
  await expect(page.getByText("No such file or directory")).toBeVisible();
});

test("404 links keep modified clicks for the browser", async ({ page }) => {
  await page.goto("/wrk");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await page.getByRole("link", { name: /selected work/ }).click({ modifiers: ["ControlOrMeta"] });
  await expect(page).toHaveURL(/\/wrk$/);
});

test("client navigation home renders featured work with its data", async ({ page }) => {
  await page.goto("/work");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await page.locator("nav").first().locator('a[href="/"]').first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('main a[href^="/work/"]').first()).toBeVisible();
});
