import { expect, test, type Page } from "@playwright/test";

const THEMES = ["portrait", "profile", "one-screen", "reading"] as const;
const PAGES = ["/", "/work", "/work/01-jump", "/writing", "/about", "/resume", "/contact", "/no-such-page"];

async function open(page: Page, theme: string, path = "/", mode = "light") {
  await page.addInitScript(([t, m]) => {
    localStorage.setItem("ds-theme-name", t!);
    localStorage.setItem("ds-theme", m!);
  }, [theme, mode]);
  await page.goto(path);
  await expect(page.locator(`html[data-hydrated][data-theme-name="${theme}"]`)).toBeAttached();
}
const time = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

for (const theme of THEMES) {
  test.describe(theme, () => {
    test("every page has one h1, no error and no sideways scroll at 320 px", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.setViewportSize({ width: 320, height: 700 });
      for (const path of PAGES) {
        await open(page, theme, path);
        await expect(page.getByRole("heading", { level: 1 }), path).toHaveCount(1);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBe(0);
      }
      expect(errors).toEqual([]);
    });

    test("the time switch adds more, and the choice stays on the way back", async ({ page }) => {
      await open(page, theme);
      const height = () => page.evaluate(() => document.documentElement.scrollHeight);
      await expect(time(page, "3 minutes")).toHaveAttribute("aria-pressed", "true");
      await time(page, "30 seconds").click();
      await expect(page.getByRole("heading", { level: 2, name: "Every job" })).toHaveCount(0);
      const short = await height();
      await time(page, "All of it").click();
      await expect(page.getByRole("heading", { level: 2, name: "Every job" })).toBeVisible();
      expect(await height()).toBeGreaterThan(short + 1500);
      await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "About" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "About" })).toBeVisible();
      await page.goBack();
      await expect(time(page, "All of it")).toHaveAttribute("aria-pressed", "true");
    });

    test("a technology marks its jobs, and a job shows what was done", async ({ page }) => {
      await open(page, theme);
      const chip = page.getByRole("group", { name: "Technologies" }).getByRole("button", { name: "Docker", exact: true });
      await chip.click();
      await expect(page.getByText(/^Docker: \d of 9 jobs/)).toBeVisible();
      const jobs = page.getByRole("group", { name: "Jobs, newest first" });
      await expect(jobs.locator(".is-out")).toHaveCount(4);
      await jobs.getByRole("button", { name: /^Springbot/ }).focus();
      await page.keyboard.press("Enter");
      await expect(page.locator(".pf-picked").getByRole("heading", { name: "Springbot" })).toBeVisible();
      await chip.click();
      await expect(jobs.locator(".is-out")).toHaveCount(0);
    });

    test("controls of the home page are large enough to hit", async ({ page }) => {
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await open(page, theme);
        const small = await page.locator("main").locator("a, button").evaluateAll((all) =>
          all.filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => [e.textContent!.trim(), Math.round(e.getBoundingClientRect().height)] as const).filter(([, h]) => h < 40 && h > 0),
        );
        // The titles of written-out projects are headings; the link below each of them is the target.
        expect(small.filter(([text]) => !/^(Jump|HIPAA|GoFan|TRPZ|Editorial)/.test(text))).toEqual([]);
      }
    });

    test("no motion runs longer than 300 ms, and none with reduced motion", async ({ page }) => {
      const longest = () => page.evaluate(() => Math.max(0, ...[...document.querySelectorAll(".pf *")].flatMap((e) => {
        const s = getComputedStyle(e);
        return [...(s.animationName === "none" ? [] : s.animationDuration.split(",")), ...s.transitionDuration.split(",")].map((d) => parseFloat(d) * (d.includes("ms") ? 1 : 1000));
      })));
      await open(page, theme);
      expect(await longest()).toBeLessThanOrEqual(300);
      await page.emulateMedia({ reducedMotion: "reduce" });
      expect(await page.locator(".pf-seg").evaluate((e) => getComputedStyle(e, "::before").transitionDuration)).toMatch(/^0s/);
      expect(await page.locator(".pf-swap").first().evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
    });

    test("a project shows its drawing and its result", async ({ page }) => {
      await open(page, theme, "/work/05-editorial");
      await expect(page.getByRole("img", { name: /^Illustration: articles/ })).toBeVisible();
      await expect(page.getByText("$9,600 a year")).toBeVisible();
    });
  });
}

test("portrait: projects open in place, one at a time", async ({ page }) => {
  await open(page, "portrait");
  const project = (name: string) => page.locator("#work").getByRole("button", { name });
  await expect(project("Jump")).toHaveAttribute("aria-expanded", "true");
  await project("TRPZ").click();
  await expect(project("TRPZ")).toHaveAttribute("aria-expanded", "true");
  await expect(project("Jump")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".pf-folds__view").getByRole("img", { name: /booking a trip/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Read the case study: Jump" })).toBeHidden();
  await project("TRPZ").click();
  await expect(project("TRPZ")).toHaveAttribute("aria-expanded", "false");
});

test("profile: the panel stays on every page, with the menu and the email address", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "profile");
  const side = page.locator(".pr-side");
  await page.mouse.wheel(0, 900);
  await expect(side.getByRole("link", { name: "David Miller" })).toBeInViewport();
  await side.getByRole("button", { name: /^Copy the email address/ }).click();
  await expect(side.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("hello@digitalseraph.com");
  await side.getByRole("link", { name: "Work", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Work" })).toBeVisible();
  await expect(side.getByRole("link", { name: "Work", exact: true })).toHaveAttribute("aria-current", "page");
  await side.getByRole("button", { name: "Theme" }).click();
  for (const item of [page.getByRole("menuitemradio").first(), page.getByRole("menuitemradio").last()]) await expect(item).toBeInViewport();
});

for (const theme of ["profile", "one-screen"]) {
  test(`${theme}: the tabs work with the arrow keys`, async ({ page }) => {
    await open(page, theme);
    await page.getByRole("tab", { name: "Jump" }).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByRole("tab", { name: /^Editorial/ })).toBeFocused();
    await expect(page.getByRole("tabpanel", { name: /^Editorial/ })).toContainText("$9,600 a year");
  });
}

test("one screen: 30 seconds fit on one screen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "one-screen");
  await time(page, "30 seconds").click();
  const panels = (await page.locator(".os").boundingBox())!;
  expect(panels.y + panels.height).toBeLessThanOrEqual(900);
});
