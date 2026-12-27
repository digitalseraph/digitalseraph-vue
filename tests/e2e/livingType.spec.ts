import { test, expect, type Page } from "@playwright/test";

async function openLivingType(page: Page, path = "/") {
  await page.addInitScript(() => localStorage.setItem("ds-theme-name", "living-type"));
  await page.goto(path);
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await expect(page.locator("html[data-theme-name='living-type']")).toBeAttached();
}

test.describe("living type", () => {
  test("applies the theme, its body font and the skip link", async ({ page }) => {
    await openLivingType(page);
    const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(font.startsWith('"Bricolage Grotesque"')).toBe(true);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  });

  test("renders the primary nav with the current page marked", async ({ page }) => {
    await openLivingType(page, "/work");
    const nav = page.getByRole("navigation", { name: "Primary" });
    await expect(nav.getByRole("link")).toHaveText(["Work", "Writing", "Résumé", "About", "Contact"]);
    await expect(nav.getByRole("link", { name: "Work" })).toHaveAttribute("aria-current", "page");
  });

  test("Ctrl+K opens nothing", async ({ page }) => {
    await openLivingType(page);
    await page.keyboard.press("Control+K");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("mode toggle flips the page palette", async ({ page }) => {
    await openLivingType(page);
    await page.getByRole("button", { name: "Switch to light mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("button", { name: "Switch to dark mode" })).toHaveAttribute("aria-pressed", "true");
  });

  test("picker opens with ArrowDown, Escape returns focus, Default swaps without reload", async ({ page }) => {
    await openLivingType(page);
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));
    const trigger = page.getByRole("button", { name: "Theme" });
    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitemradio", { name: "Living type" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await page.keyboard.press("ArrowDown");
    await page.getByRole("menuitemradio", { name: "Default", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme-name", "default");
    await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "work" })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test.describe("narrow screens", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("Menu opens a dialog, Escape closes it and returns focus", async ({ page }) => {
      await openLivingType(page);
      const trigger = page.getByRole("button", { name: "Menu" });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "Menu" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("link").first()).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });

    test("Menu keeps Tab inside and closes on navigation", async ({ page }) => {
      await openLivingType(page);
      await page.getByRole("button", { name: "Menu" }).click();
      const dialog = page.getByRole("dialog", { name: "Menu" });
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press("Tab");
        expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      }
      await dialog.getByRole("link", { name: "About" }).click();
      await expect(page).toHaveURL(/\/about$/);
      await expect(dialog).toHaveCount(0);
    });
  });
});
