import { test, expect } from "@playwright/test";
import { THEME_IDS } from "../../shared/themeIds";

test.describe("mobile navigation", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("menu trigger is visible below md breakpoint", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: /open navigation menu/i })).toBeVisible();
  });

  test("tapping menu opens the drawer with nav links", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    const trigger = page.getByRole("button", { name: /open navigation menu/i });
    await trigger.click();
    const drawer = page.getByRole("dialog", { name: /site navigation/i });
    await expect(drawer).toBeVisible();
    // All 5 top-level routes should be reachable from the drawer
    for (const label of ["about", "work", "résumé", "writing", "contact"]) {
      await expect(drawer.getByRole("link", { name: new RegExp(label, "i") })).toBeVisible();
    }
  });

  test("Escape closes the drawer and returns focus to trigger", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    const trigger = page.getByRole("button", { name: /open navigation menu/i });
    await trigger.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("clicking the $ exit button closes the drawer", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    await page.getByRole("button", { name: /open navigation menu/i }).click();
    await page.getByRole("button", { name: /close navigation/i }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("route navigation from the drawer closes it", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    await page.getByRole("button", { name: /open navigation menu/i }).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("link", { name: /about/i }).first().click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

test.describe("mobile theme picker", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("picker menu items stay inside the viewport", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    await page.getByRole("button", { name: /open navigation menu/i }).click();
    const drawer = page.getByRole("dialog", { name: /site navigation/i });
    await drawer.getByRole("button", { name: "Theme" }).click();
    const items = drawer.getByRole("menuitemradio");
    await expect(items).toHaveCount(THEME_IDS.length + 1);
    for (const item of await items.all()) {
      const box = await item.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(390);
      expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    }
  });
});
