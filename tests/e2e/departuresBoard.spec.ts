import { test, expect, type Page } from "@playwright/test";

async function openDeparturesBoard(page: Page, path = "/") {
  await page.addInitScript(() => localStorage.setItem("ds-theme-name", "departures-board"));
  await page.goto(path);
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await expect(page.locator("html[data-theme-name='departures-board']")).toBeAttached();
}

test.describe("departures board", () => {
  test("applies the theme, Geist body, mono wordmark and the skip link", async ({ page }) => {
    await openDeparturesBoard(page);
    const body = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(body.startsWith('Geist')).toBe(true);
    const mark = await page.locator("header a[href='/']").evaluate((el) => getComputedStyle(el).fontFamily);
    expect(mark.startsWith('"Martian Mono"')).toBe(true);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  });

  test("renders the primary nav with the current page marked", async ({ page }) => {
    await openDeparturesBoard(page, "/work");
    const nav = page.getByRole("navigation", { name: "Primary" });
    await expect(nav.getByRole("link")).toHaveText(["Work", "Writing", "Résumé", "About", "Contact"]);
    await expect(nav.getByRole("link", { name: "Work" })).toHaveAttribute("aria-current", "page");
  });

  test("Ctrl+K opens nothing", async ({ page }) => {
    await openDeparturesBoard(page);
    for (const chord of ["Control+K", "Meta+K"]) {
      await page.keyboard.press(chord);
      await page.waitForTimeout(200);
      await expect(page.getByRole("dialog", { name: "Command palette" })).toHaveCount(0);
    }
  });

  test("picker opens, Escape returns focus, Living type swaps without reload", async ({ page }) => {
    await openDeparturesBoard(page);
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));
    const trigger = page.getByRole("button", { name: "Theme" });
    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitemradio", { name: "Living type" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await page.keyboard.press("ArrowDown");
    await page.getByRole("menuitemradio", { name: "Living type" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme-name", "living-type");
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test.describe("phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("Menu opens a dialog and Escape returns focus", async ({ page }) => {
      await openDeparturesBoard(page);
      const button = page.getByRole("button", { name: "Menu" });
      await button.click();
      await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCount(0);
      await expect(button).toBeFocused();
    });
  });
});
