import { test, expect } from "@playwright/test";

// Runs in the static and worker projects. Light mode and reduced motion are read on
// the client only, so they are the cases where an early read breaks hydration.
const cases = [
  { name: "dark", colorScheme: "dark", reducedMotion: "no-preference" },
  { name: "light", colorScheme: "light", reducedMotion: "no-preference" },
  { name: "reduced motion", colorScheme: "dark", reducedMotion: "reduce" },
] as const;

for (const { name, ...media } of cases) {
  test(`/ hydrates without a mismatch warning (${name})`, async ({ page }) => {
    const messages: string[] = [];
    page.on("console", (msg) => messages.push(msg.text()));
    await page.emulateMedia(media);
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    expect(messages.filter((text) => /hydration/i.test(text))).toEqual([]);
  });
}
