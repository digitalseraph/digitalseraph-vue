import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect } from "@playwright/test";
import { HEAD_SCRIPT } from "../../app/themes/headScript";

test("default visitor never sees theme-pending", async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as { pendingAtDcl: boolean }).pendingAtDcl =
        document.documentElement.classList.contains("theme-pending");
    });
  });
  await page.goto("/");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  expect(await page.evaluate(() => (window as unknown as { pendingAtDcl: boolean }).pendingAtDcl)).toBe(false);
  await expect(page.locator("html")).not.toHaveClass(/theme-pending/);
});

test("stored theme equal to the site default never sees theme-pending", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("ds-theme-name", "default");
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as { pendingAtDcl: boolean }).pendingAtDcl =
        document.documentElement.classList.contains("theme-pending");
    });
  });
  await page.goto("/");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  expect(await page.evaluate(() => (window as unknown as { pendingAtDcl: boolean }).pendingAtDcl)).toBe(false);
  await expect(page.locator("html")).not.toHaveClass(/theme-pending/);
});

test("failsafe un-hides when the theme cannot load", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ds-theme-name", "living-type"));
  await page.route("**/_nuxt/**", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/theme-pending/);
  await expect(page.locator("html")).not.toHaveClass(/theme-pending/, { timeout: 2000 });
  await expect(page.locator("#__nuxt")).toBeVisible();
});

test("no JavaScript shows the site default", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("html")).not.toHaveClass(/theme-pending/);
  } finally {
    await context.close();
  }
});

test("built HTML carries HEAD_SCRIPT byte for byte", () => {
  const built = readFileSync(resolve(process.cwd(), ".output/public/index.html"), "utf8");
  expect(built).toContain(`>${HEAD_SCRIPT}</script>`);
});
