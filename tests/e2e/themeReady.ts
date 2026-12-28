import { test as base, expect, type Page } from "@playwright/test";
import { THEME_NAME_STORAGE_KEY } from "../../app/themes/headScript";
import { isThemeId } from "../../app/themes/ids";

// The prerendered HTML carries the site default theme; a stored theme swaps in after hydration.
// Specs that drive one theme's own UI (the default theme's command palette and résumé terminal)
// use this `test`, whose page.goto waits for that swap to finish. A slow theme can swap in after
// theme-pending is gone, so it waits for the stored theme itself.
export const test = base.extend({
  page: async ({ page }, use) => {
    const goto = page.goto.bind(page);
    page.goto = async (url, options) => {
      const response = await goto(url, options);
      await expect(page.locator("html[data-hydrated]")).toBeAttached();
      const stored = await page.evaluate((k) => localStorage.getItem(k), THEME_NAME_STORAGE_KEY);
      if (isThemeId(stored)) await expect(page.locator("html")).toHaveAttribute("data-theme-name", stored);
      await expect(page.locator("html")).not.toHaveClass(/theme-pending/);
      return response;
    };
    await use(page);
  },
});

/**
 * Holds every script and stylesheet the served page does not need itself until the returned function
 * is called: the page hydrates in the site theme, but no other theme can load. The HTML names the
 * other themes' files too, as prefetch links; those are held as well.
 */
export async function holdThemeAssets(page: Page, path: string) {
  const html = (await (await page.request.get(path)).text()).replace(/<link rel="prefetch"[^>]*>/g, "");
  let release!: () => void;
  const released = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/\/_nuxt\/.*\.(js|css)$/, async (route) => {
    if (!html.includes(new URL(route.request().url()).pathname)) await released;
    await route.continue();
  });
  return release;
}

export { expect };
