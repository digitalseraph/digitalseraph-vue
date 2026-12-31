import { test, expect } from "@playwright/test";
import { HEAD_SCRIPT } from "../../app/themes/headScript";
import { THEME_IDS, THEME_LABELS, type ThemeId } from "../../app/themes/ids";
import { holdThemeAssets } from "./themeReady";

const STORAGE_KEY = "ds-theme-name";
// The site default is content in D1; these specs follow whatever the served Worker reads.
let SITE_DEFAULT: ThemeId;
let NOT_SITE_DEFAULT: ThemeId;

test.describe("site default", () => {
  // A fresh visitor: no stored theme (the config seeds one for every other spec).
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeAll(async ({ request }) => {
    SITE_DEFAULT = ((await (await request.get("/api/content/site")).json()) as { theme: ThemeId }).theme;
    NOT_SITE_DEFAULT = THEME_IDS.find((t) => t !== SITE_DEFAULT)!;
  });

  test("default visitor never sees theme-pending", async ({ page }) => {
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        (window as unknown as { pendingAtDcl: boolean }).pendingAtDcl =
          document.documentElement.classList.contains("theme-pending");
      });
    });
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    await expect(page.locator("html")).toHaveAttribute("data-theme-name", SITE_DEFAULT);
    expect(await page.evaluate(() => (window as unknown as { pendingAtDcl: boolean }).pendingAtDcl)).toBe(false);
    await expect(page.locator("html")).not.toHaveClass(/theme-pending/);
  });

  test("stored theme equal to the site default never sees theme-pending", async ({ page }) => {
    await page.addInitScript(
      ([k, theme]) => {
        localStorage.setItem(k, theme);
        document.addEventListener("DOMContentLoaded", () => {
          (window as unknown as { pendingAtDcl: boolean }).pendingAtDcl =
            document.documentElement.classList.contains("theme-pending");
        });
      },
      [STORAGE_KEY, SITE_DEFAULT],
    );
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    expect(await page.evaluate(() => (window as unknown as { pendingAtDcl: boolean }).pendingAtDcl)).toBe(false);
    await expect(page.locator("html")).not.toHaveClass(/theme-pending/);
  });

  test("use site default clears the choice", async ({ page }) => {
    await page.addInitScript(
      ([k, theme]) => {
        // Seed once so the reload-free flow below is not overwritten on later navigations.
        if (!sessionStorage.getItem("seeded")) {
          sessionStorage.setItem("seeded", "1");
          localStorage.setItem(k, theme);
        }
      },
      [STORAGE_KEY, NOT_SITE_DEFAULT],
    );
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    await expect(page.locator("html")).toHaveAttribute("data-theme-name", NOT_SITE_DEFAULT);

    await page.getByRole("button", { name: "Theme" }).first().focus();
    await page.keyboard.press("Enter");
    await page.getByRole("menuitemradio", { name: "Use site default" }).first().click();

    await expect(page.locator("html")).toHaveAttribute("data-theme-name", SITE_DEFAULT);
    expect(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)).toBeNull();
  });

  test("a stored theme that loads slowly switches in late, with the page visible before that", async ({ page }) => {
    await page.addInitScript(([k, theme]) => localStorage.setItem(k, theme), [STORAGE_KEY, NOT_SITE_DEFAULT] as const);
    const release = await holdThemeAssets(page, "/");
    // Not "load": the held theme's stylesheets can hold that event back.
    await page.goto("/", { waitUntil: "commit" });
    const html = page.locator("html");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    // The failsafe shows the site theme while the stored one is still loading.
    await expect(html).not.toHaveClass(/theme-pending/);
    await expect(html).toHaveAttribute("data-theme-name", SITE_DEFAULT);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    release();
    await expect(html).toHaveAttribute("data-theme-name", NOT_SITE_DEFAULT);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)).toBe(NOT_SITE_DEFAULT);
  });

  test("a slow first pick in the picker applies once the theme has loaded", async ({ page }) => {
    await page.clock.install();
    const release = await holdThemeAssets(page, "/");
    await page.goto("/");
    const html = page.locator("html");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    await page.getByRole("button", { name: "Theme" }).first().click();
    await page
      .getByRole("menuitemradio", { name: THEME_LABELS[NOT_SITE_DEFAULT], exact: true })
      .first()
      .click();
    await page.clock.fastForward(10_000); // well past the 1.5 s failsafe
    await expect(html).toHaveAttribute("data-theme-name", SITE_DEFAULT);

    release();
    await expect(html).toHaveAttribute("data-theme-name", NOT_SITE_DEFAULT);
    expect(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)).toBe(NOT_SITE_DEFAULT);
  });

  test("stored theme that no longer exists is ignored", async ({ page }) => {
    await page.addInitScript((k) => localStorage.setItem(k, "retired-theme"), STORAGE_KEY);
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    await expect(page.locator("html")).toHaveAttribute("data-theme-name", SITE_DEFAULT);
    await expect(page.locator("html")).not.toHaveClass(/theme-pending/);
  });
});

test("failsafe un-hides when the theme cannot load", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ds-theme-name", "living-type"));
  await page.route("**/_nuxt/**", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/theme-pending/);
  await expect(page.locator("html")).not.toHaveClass(/theme-pending/, { timeout: 3000 });
  await expect(page.locator("#__nuxt")).toBeVisible();
});

test("no JavaScript shows the site default", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("html")).not.toHaveClass(/theme-pending/);
  } finally {
    await context.close();
  }
});

test("served HTML carries HEAD_SCRIPT byte for byte", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toContain(`>${HEAD_SCRIPT}</script>`);
});

test("picker choice persists across reload", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  // The stored theme can swap in some time after hydration; a menu opened before that would close.
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "default");

  const trigger = page.getByRole("button", { name: "Theme" }).first();
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemradio", { name: "Default" }).first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");

  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "living-type");
  expect(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)).toBe("living-type");

  await page.reload();
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "living-type");
  await expect(page.locator("html")).not.toHaveClass(/theme-pending/);
});

test("switching on a deep page keeps the URL and scroll", async ({ page }) => {
  await page.goto("/work/01-jump");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  // The stored default theme swaps in after hydration; its command palette exists only after that.
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "default");
  await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));
  // A font that arrives later can change the height of the text above, and the browser then moves
  // the page along to keep the reader's place. That is not the switch's doing, so wait for the fonts.
  await page.evaluate(() => {
    document.body.getBoundingClientRect(); // lays the page out, which asks for its fonts
    return document.fonts.ready.then(() => undefined);
  });
  // Scroll inside the poll: the swapped-in view may still be growing to its full height.
  await expect
    .poll(() =>
      page.evaluate(() => {
        window.scrollTo(0, 600);
        return window.scrollY;
      }),
    )
    .toBeGreaterThan(550);
  const before = await page.evaluate(() => window.scrollY);

  const accel = process.platform === "darwin" ? "Meta" : "Control";
  await page.keyboard.press(`${accel}+K`);
  const palette = page.getByRole("dialog", { name: /command palette/i });
  await palette.getByRole("combobox").fill("theme: living type");
  await page.keyboard.press("Enter");

  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "living-type");
  await expect(page).toHaveURL(/\/work\/01-jump$/);
  expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  // A theme with its own layout remounts the shell; the store puts the scroll back within a few frames.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before - 50);
  const after = await page.evaluate(() => window.scrollY);
  expect(Math.abs(after - before)).toBeLessThanOrEqual(50);
});

for (const path of ["/work/01-jump", "/work", "/about", "/"]) {
  test(`switching on ${path} asks for no content again, so a slow or failing answer cannot hurt`, async ({ page }) => {
    // The home page through a link: the first page's HTML does not carry what the home views need.
    await page.goto(path === "/" ? "/contact" : path);
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    await expect(page.locator("html")).toHaveAttribute("data-theme-name", "default");
    if (path === "/") {
      await page.getByRole("navigation").getByRole("link", { name: "~/digitalseraph.com" }).first().click();
      await expect(page).toHaveURL(/\/$/);
      await page.waitForLoadState("networkidle");
    }
    const asked: string[] = [];
    await page.route("**/api/content/**", (route) => {
      asked.push(new URL(route.request().url()).pathname);
      return route.fulfill({ status: 429, body: "limited" });
    });
    await expect.poll(() => page.evaluate(() => { window.scrollTo(0, 100); return window.scrollY; })).toBe(100);

    // Not the picker: the header hides on the way down.
    await page.keyboard.press("ControlOrMeta+K");
    await page.getByRole("dialog", { name: /command palette/i }).getByRole("combobox").fill("theme: living type");
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme-name", "living-type");
    // The incoming theme's own page, not what is left of the old one.
    await expect(page.locator(".lt-main").getByRole("heading", { level: 1 })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
    await expect(page.getByRole("heading", { level: 1 }).first()).not.toHaveText("Content failed to load");
    expect(asked).toEqual([]);
  });
}

test("picking Living type on a project page swaps in place without a reload", async ({ page }) => {
  await page.goto("/work/01-jump");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "default");
  const title = await page.getByRole("heading", { level: 1 }).first().innerText();
  await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

  await page.getByRole("button", { name: "Theme" }).first().click();
  await page.getByRole("menuitemradio", { name: "Living type" }).first().click();

  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "living-type");
  await expect(page).toHaveURL(/\/work\/01-jump$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
});

test("Living type entrance plays on first mount only, not after going back", async ({ page }) => {
  await page.addInitScript((k) => localStorage.setItem(k, "living-type"), STORAGE_KEY);
  await page.goto("/");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  // The site theme has an Introduction region too, so wait for the stored theme.
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "living-type");
  const hero = page.getByRole("region", { name: "Introduction" });
  await expect(hero).toHaveAttribute("data-enter", "true");

  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Work" }).click();
  await expect(page).toHaveURL(/\/work$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(hero).toBeVisible();
  await expect(hero).not.toHaveAttribute("data-enter");
});

// Per theme: body font and ground (dark mode, the default for a fresh visitor).
const THEME_LOOKS = {
  default: { font: "Space Grotesk", ground: "rgb(10, 10, 10)" },
  "departures-board": { font: "Geist", ground: "rgb(29, 31, 34)" },
  "living-type": { font: "Bricolage Grotesque", ground: "rgb(23, 24, 27)" },
} as const;

test("switching default, Departures board, Living type, default keeps the page and loads each look", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => localStorage.setItem("ds-theme", "dark"));
  await page.goto("/work/01-jump");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await expect(page.locator("html")).toHaveAttribute("data-theme-name", "default");
  const title = await page.getByRole("heading", { level: 1 }).first().innerText();
  await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

  async function expectLook(name: keyof typeof THEME_LOOKS) {
    await expect(page.locator("html")).toHaveAttribute("data-theme-name", name);
    await expect(page).toHaveURL(/\/work\/01-jump$/);
    // The board h1 also holds its aria-hidden tiles, so match the title as a substring.
    await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
    const { font, ground } = THEME_LOOKS[name];
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.body).fontFamily))
      .toContain(font);
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
      .toBe(ground);
  }

  async function pick(label: string) {
    await page.getByRole("button", { name: "Theme" }).first().click();
    await page.getByRole("menuitemradio", { name: label, exact: true }).first().click();
  }

  await expectLook("default");
  await pick("Departures board");
  await expectLook("departures-board");
  await pick("Living type");
  await expectLook("living-type");
  await pick("Default");
  await expectLook("default");
});
