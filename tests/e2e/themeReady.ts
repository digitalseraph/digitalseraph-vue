import { test as base, expect } from "@playwright/test";

// The prerendered HTML carries the site default theme; a stored theme swaps in after hydration.
// Specs that drive one theme's own UI (the default theme's command palette and résumé terminal)
// use this `test`, whose page.goto waits for that swap to finish.
export const test = base.extend({
  page: async ({ page }, use) => {
    const goto = page.goto.bind(page);
    page.goto = async (url, options) => {
      const response = await goto(url, options);
      await expect(page.locator("html[data-hydrated]")).toBeAttached();
      await expect(page.locator("html")).not.toHaveClass(/theme-pending/);
      return response;
    };
    await use(page);
  },
});

export { expect };
