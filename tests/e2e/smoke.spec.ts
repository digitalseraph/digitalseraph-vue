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
  // Ensure the app is hydrated so the global keydown listener is bound
  await expect(page.locator("nav").first()).toBeVisible();
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await page.keyboard.press("Control+K");
  await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
  await page.getByRole("textbox").fill("work");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/work/);
});

test("theme toggle flips data-theme and persists", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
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

  test("first visit is light before hydration, no dark flash", async ({ page }) => {
    // Init script runs before page scripts: clear storage, then record the theme
    // at DOMContentLoaded, when the head script has run but Vue has not hydrated.
    await page.addInitScript(() => {
      localStorage.removeItem("ds-theme");
      document.addEventListener("DOMContentLoaded", () => {
        (window as unknown as { __themeAtDcl: string | undefined }).__themeAtDcl =
          document.documentElement.dataset.theme;
      });
    });
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const atDcl = await page.evaluate(
      () => (window as unknown as { __themeAtDcl: string | undefined }).__themeAtDcl,
    );
    expect(atDcl).toBe("light");
  });
});
