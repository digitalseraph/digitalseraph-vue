import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { THEME_IDS } from "../../shared/themeIds";

const PAGES = ["/", "/about", "/work", "/work/01-jump", "/writing", "/resume", "/contact"];
const MODES = ["dark", "light"] as const;
const THEMES = THEME_IDS;
const MENU_THEMES = THEME_IDS.filter((id) => id !== "default");
const BLOCKING = ["serious", "critical"];

// Reduced motion shows every section at full opacity so axe sees (and measures) all content.
test.use({ reducedMotion: "reduce" });

type Mode = (typeof MODES)[number];

async function open(page: Page, path: string, theme: string, mode: Mode) {
  await page.addInitScript(
    ([t, m]) => {
      localStorage.setItem("ds-theme-name", t);
      localStorage.setItem("ds-theme", m);
    },
    [theme, mode],
  );
  await page.goto(path);
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme-name", theme);
  if (mode === "light") await expect(html).toHaveAttribute("data-theme", "light");
  else await expect(html).not.toHaveAttribute("data-theme", "light");
}

async function expectNoBlocking(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const blocking = violations.filter((v) => BLOCKING.includes(v.impact ?? ""));

  expect(
    blocking.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

for (const theme of THEMES) {
  for (const mode of MODES) {
    for (const path of PAGES) {
      test(`${path} has no serious a11y violations (${theme}, ${mode})`, async ({ page }) => {
        await open(page, path, theme, mode);
        await expectNoBlocking(page);
      });
    }

    // The open picker menu is an overlay the page scans never see.
    test(`theme picker menu has no serious a11y violations (${theme}, ${mode})`, async ({ page }) => {
      await open(page, "/", theme, mode);
      await page.getByRole("button", { name: "Theme" }).first().click();
      await expect(page.getByRole("menuitemradio", { name: "Default", exact: true }).first()).toBeVisible();
      await expectNoBlocking(page);
    });
  }
}

// The mobile Menu dialog is an overlay only the non-default themes have.
for (const theme of MENU_THEMES) {
  test.describe(`${theme} menu`, () => {
    test.use({ viewport: { width: 390, height: 844 } });

    for (const mode of MODES) {
      test(`open Menu has no serious a11y violations (${theme}, ${mode})`, async ({ page }) => {
        await open(page, "/", theme, mode);
        await page.getByRole("button", { name: "Menu" }).click();
        await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
        await expectNoBlocking(page);
      });
    }
  });
}
