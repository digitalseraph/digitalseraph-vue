import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { THEME_IDS, THEME_LABELS, type ThemeId } from "../../app/themes/ids";
import { expect, holdThemeAssets, test } from "./themeReady";

const LOAD_LIMIT_MS = 30_000;

let siteDefault: ThemeId;
test.beforeAll(async ({ request }) => {
  siteDefault = ((await (await request.get("/api/content/site")).json()) as { theme: ThemeId }).theme;
});

const notice = (page: Page) => page.locator(".theme-notice");

/** Opens the home page in a theme, with every other theme held back. */
async function openIn(page: Page, theme: ThemeId, mode: "dark" | "light" = "dark") {
  await page.addInitScript(([t, m]) => {
    // Once: the reload under test has to keep what the page stored.
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("ds-theme-name", t);
    localStorage.setItem("ds-theme", m);
  }, [theme, mode] as const);
  await page.clock.install();
  await page.goto("/");
  const release = await holdThemeAssets(page, "/");
  // The site theme is loaded already.
  const target = THEME_IDS.find((id) => id !== theme && id !== siteDefault)!;
  return { release, target, label: THEME_LABELS[target] };
}

const pick = (page: Page, label: string) => page.getByRole("menuitemradio", { name: label, exact: true }).first().click();

test("a slow pick is said to be loading, and the notice goes when the theme is there", async ({ page }) => {
  const { release, target, label } = await openIn(page, "default");
  await page.getByRole("button", { name: "Theme" }).first().click();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 10_000));
  await pick(page, label);
  await page.clock.runFor(300);
  await expect(notice(page).getByRole("status")).toHaveText("");
  await page.clock.runFor(200);
  await expect(notice(page).getByRole("status")).toHaveText(`Loading ${label}...`);

  release();
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", target);
  await expect(notice(page).getByRole("status")).toHaveText("");
});

test("after a failed pick, the reload brings the picked theme", async ({ page }) => {
  const { release, target, label } = await openIn(page, "default");
  await page.getByRole("button", { name: "Theme" }).first().click();
  await pick(page, label);
  await page.clock.fastForward(LOAD_LIMIT_MS);
  await expect(notice(page).getByRole("status")).toHaveText(`${label} could not load.`);
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "default");

  release();
  await notice(page).getByRole("button", { name: "Reload and try again" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", target);
  await expect(notice(page).getByRole("status")).toHaveText("");
});

test("a pick in the command palette is told too, and can be dismissed", async ({ page }) => {
  const { release, label } = await openIn(page, "default");
  await page.keyboard.press("ControlOrMeta+K");
  const palette = page.getByRole("dialog", { name: /command palette/i });
  await palette.getByRole("combobox").fill(`theme: ${label.toLowerCase()}`);
  await page.keyboard.press("Enter");
  await page.clock.fastForward(LOAD_LIMIT_MS);
  await expect(notice(page).getByRole("status")).toHaveText(`${label} could not load.`);
  await notice(page).getByRole("button", { name: "Dismiss" }).click();
  await expect(notice(page).getByRole("status")).toHaveText("");
  await expect(notice(page).getByRole("button")).toHaveCount(0);
  await expect(page.locator("#main")).toBeFocused();
  release();
});

for (const theme of THEME_IDS) {
  for (const mode of ["dark", "light"] as const) {
    test.describe(`on a phone, ${theme}, ${mode}`, () => {
      test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });

      test("a pick closes the menu, and the notice is readable", async ({ page }) => {
        const { release, label } = await openIn(page, theme, mode);
        await page.getByRole("button", { name: theme === "default" ? /open navigation menu/i : "Menu" }).click();
        await page.getByRole("dialog").getByRole("button", { name: "Theme" }).click();
        await pick(page, label);
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await page.clock.fastForward(LOAD_LIMIT_MS);
        await expect(notice(page).getByRole("status")).toHaveText(`${label} could not load.`);
        const box = (await notice(page).boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(390);

        const { violations } = await new AxeBuilder({ page }).include(".theme-notice").analyze();
        expect(violations.map((v) => v.id)).toEqual([]);
        release();
      });
    });
  }
}
