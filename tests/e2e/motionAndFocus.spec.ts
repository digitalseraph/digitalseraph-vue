import type { Page } from "@playwright/test";
import { THEME_IDS } from "../../shared/themeIds";
import { expect, test } from "./themeReady";

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("the moving skills can be paused and started again", async ({ page }) => {
  await page.goto("/");
  const pause = page.getByRole("button", { name: "Pause the moving skills" });
  await pause.scrollIntoViewIfNeeded();
  const states = () => page.locator(".marquee-track").evaluateAll((tracks) => tracks.map((t) => getComputedStyle(t).animationPlayState));
  expect(await states()).toEqual(["running", "running"]);
  await pause.click();
  expect(await states()).toEqual(["paused", "paused"]);
  await page.getByRole("button", { name: "Play the moving skills" }).click();
  expect(await states()).toEqual(["running", "running"]);
});

test("with reduced motion nothing moves, so there is nothing to pause", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^(Pause|Play) the/ })).toHaveCount(0);
});

test("the top bar comes back when the keyboard reaches it", async ({ page }) => {
  await page.goto("/work/01-jump");
  const bar = page.getByRole("navigation", { name: "Primary" }).first();
  // Again and again: the stored theme can still be swapping in, and that brings a new bar.
  await expect(async () => {
    await page.mouse.wheel(0, 300);
    await expect(bar).not.toBeInViewport({ timeout: 500 });
  }).toPass();
  await bar.getByRole("link", { name: "about" }).focus();
  await page.keyboard.press("Tab"); // so that the focus counts as the keyboard's
  await expect(bar).toBeInViewport({ ratio: 1 });
});

for (const theme of THEME_IDS) {
  test(`a heading that a link jumps to is not behind the top bar (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("ds-theme-name", t), theme);
    await page.setViewportSize({ width: 1280, height: 500 });
    await page.goto("/work/01-jump");
    const heading = page.locator("#auth-and-authorization");
    // Again and again: the stored theme can still be swapping in, and that brings a new page.
    await expect(async () => {
      await page.evaluate(() => { location.hash = ""; location.hash = "auth-and-authorization"; });
      await expect(heading).toBeInViewport({ timeout: 500 });
      const isCovered = await heading.evaluate((h) => {
        const { left, top } = h.getBoundingClientRect();
        const hit = document.elementFromPoint(left + 5, top + 5);
        return !(hit && (h.contains(hit) || hit.contains(h)));
      });
      expect(isCovered).toBe(false);
    }).toPass({ timeout: 10_000 });
  });
}

test("copying is told in a region that was there before", async ({ context, page }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/contact");
  const status = page.locator("main").getByRole("status");
  await expect(status).toHaveText("");
  await page.getByRole("button", { name: "Copy hello@digitalseraph.com" }).click();
  await expect(status).toHaveText("copied");
});

test("the paused resume demo is quite still, its cursor too", async ({ page }) => {
  await page.goto("/");
  const pause = page.getByRole("button", { name: "Pause the resume demo" });
  await pause.scrollIntoViewIfNeeded();
  await pause.click();
  const cursor = page.locator(".resume-demo .cursor-blink");
  expect(await cursor.evaluate((c) => { const s = getComputedStyle(c); return [s.animationName, s.opacity]; })).toEqual(["none", "1"]);
});

test("a blocked clipboard is told, without a sideways scroll on a phone", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("blocked")) } }));
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/contact");
  await page.getByRole("button", { name: "Copy hello@digitalseraph.com" }).click();
  await expect(page.locator("main").getByRole("status")).toHaveText("copy failed");
  expect(await sidewaysScroll(page)).toBe(0);
});

// A small phone, or a desktop browser at 400% zoom.
for (const path of ["/", "/about", "/work", "/work/01-jump", "/writing", "/resume", "/contact"]) {
  test(`${path} has no sideways scroll at 320 px`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(path);
    expect(await sidewaysScroll(page)).toBe(0);
  });
}
