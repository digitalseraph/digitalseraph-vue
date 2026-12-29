import { expect, test } from "./themeReady";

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
  await page.mouse.wheel(0, 900);
  await expect(bar).not.toBeInViewport();
  await bar.getByRole("link", { name: "about" }).focus();
  await page.keyboard.press("Tab"); // so that the focus counts as the keyboard's
  await expect(bar).toBeInViewport({ ratio: 1 });
});

for (const theme of ["default", "living-type", "departures-board"] as const) {
  test(`a heading that a link jumps to is not behind the top bar (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("ds-theme-name", t), theme);
    await page.setViewportSize({ width: 1280, height: 500 });
    await page.goto("/work/01-jump");
    await page.evaluate(() => { location.hash = "auth-and-authorization"; });
    const heading = page.locator("#auth-and-authorization");
    await expect(heading).toBeInViewport();
    const covered = await heading.evaluate((h) => {
      const { left, top } = h.getBoundingClientRect();
      const hit = document.elementFromPoint(left + 5, top + 5);
      return !(hit && (h.contains(hit) || hit.contains(h)));
    });
    expect(covered).toBe(false);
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
