import { test, expect, type Page } from "@playwright/test";
import { THEME_IDS } from "../../shared/themeIds";

const THEMES = THEME_IDS;

async function openAbout(page: Page, theme: string) {
  await page.addInitScript((t) => localStorage.setItem("ds-theme-name", t), theme);
  await page.goto("/about");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", theme);
}

for (const theme of THEMES) {
  test(`/about shows the portrait (${theme})`, async ({ page }) => {
    await openAbout(page, theme);
    const img = page.locator("img.about-portrait");
    await expect(img).toBeVisible();
    // Shape, not values: the portrait file can change.
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    const box = await img.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.abs(box!.width * 1.25 - box!.height)).toBeLessThanOrEqual(1);
  });

  test(`/about portrait rests under reduced motion (${theme})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openAbout(page, theme);
    const frame = page.locator(".about-portrait-frame");
    await expect(page.locator("img.about-portrait")).toBeVisible();
    expect(await frame.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  });
}

// toBeVisible ignores overlays, so the slats are checked directly: they must not cover the photo at rest.
test("/about board slats leave the photo uncovered when animations never run", async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "*, *::before, *::after { animation: none !important; }";
      document.head.append(style);
    });
  });
  await openAbout(page, "departures-board");
  const slats = page.locator(".db-portrait__slat");
  await expect(slats).toHaveCount(6);
  const visibility = await slats.evaluateAll((els) => els.map((el) => getComputedStyle(el).visibility));
  expect(visibility).toEqual(Array(6).fill("hidden"));
});
