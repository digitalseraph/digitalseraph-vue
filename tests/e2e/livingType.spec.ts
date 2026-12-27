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

  test("home: hero buttons are at least 44px tall", async ({ page }) => {
    await openLivingType(page);
    for (const name of ["View résumé", "Email me"]) {
      const box = await page.getByRole("link", { name, exact: true }).first().boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName("David Miller");
  });

  test("work: index renders rows and detail shows the project", async ({ page }) => {
    await openLivingType(page, "/work");
    await expect(page.getByRole("heading", { level: 1, name: "Work" })).toBeVisible();
    expect(await page.locator("a.lt-row").count()).toBeGreaterThanOrEqual(5);
    await openLivingType(page, "/work/01-jump");
    await expect(page.getByRole("heading", { level: 1, name: "Jump" })).toBeVisible();
    await expect(page.getByText("Stack", { exact: true })).toBeVisible();
  });

  test("work detail: ArrowLeft and ArrowRight step through projects", async ({ page }) => {
    await openLivingType(page, "/work/02-thrivee");
    // The sibling rows mean the index has loaded and the key handler is attached.
    await expect(page.getByRole("link", { name: /Previous project/ })).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(page).toHaveURL(/\/work\/03-gofan$/);
    await expect(page.getByRole("link", { name: /Next project/ })).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/\/work\/02-thrivee$/);
  });

  // Production has no published posts (drafts are excluded), so the generated build shows the empty state.
  test("writing: index shows the empty state when no posts are published", async ({ page }) => {
    await openLivingType(page, "/writing");
    await expect(page.getByRole("heading", { level: 1, name: "Writing" })).toBeVisible();
    await expect(page.getByText("No posts yet.")).toBeVisible();
    await expect(page.locator("a.lt-row")).toHaveCount(0);
  });

  test.describe("with motion and a fine pointer", () => {
    test.use({ reducedMotion: "no-preference", hasTouch: false });

    test("home: hero buttons still step on hover and press after the entrance", async ({ page }) => {
      await openLivingType(page);
      const button = page.getByRole("link", { name: "View résumé", exact: true });
      // The entrance ends by 1.07s; nothing may hold its end transform after that.
      await expect.poll(() => button.evaluate((el) => el.getAnimations().length)).toBe(0);
      const transform = () => button.evaluate((el) => getComputedStyle(el).transform);
      const rest = await transform();
      await button.hover();
      await expect.poll(transform).not.toBe(rest);
      const hovered = await transform();
      await page.mouse.down();
      await expect.poll(transform).not.toBe(hovered);
      await page.mouse.up();
    });
  });

  test("home: the weight slider sets the specimen weight", async ({ page }) => {
    await openLivingType(page);
    const slider = page.getByRole("slider", { name: "Type weight" });
    await slider.fill("300");
    await expect(page.locator("#stack")).toHaveAttribute("style", /--lt-specimen-wght:\s*300/);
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

    test("home has no sideways scroll at 390px", async ({ page }) => {
      await openLivingType(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  });

  test.describe("320px", () => {
    test.use({ viewport: { width: 320, height: 640 } });

    test("home has no sideways scroll at 320px", async ({ page }) => {
      await openLivingType(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  });
});
