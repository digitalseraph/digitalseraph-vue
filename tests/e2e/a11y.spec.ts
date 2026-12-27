import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

const PAGES = ["/", "/about", "/work", "/work/01-jump", "/writing", "/resume", "/contact"];
const MODES = ["dark", "light"] as const;
const BLOCKING = ["serious", "critical"];

for (const mode of MODES) {
  for (const path of PAGES) {
    test(`${path} has no serious a11y violations (${mode})`, async ({ page }) => {
      await page.addInitScript((m) => localStorage.setItem("ds-theme", m), mode);
      await page.goto(path);
      await expect(page.locator("html[data-hydrated]")).toBeAttached();

      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      const blocking = violations.filter((v) => BLOCKING.includes(v.impact ?? ""));

      expect(
        blocking.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
      ).toEqual([]);
    });
  }
}
