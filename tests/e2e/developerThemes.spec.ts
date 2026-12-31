import { expect, test, type Page } from "@playwright/test";

const THEMES = ["live-system", "x-ray", "bug-hunt", "query"] as const;
const PAGES = ["/", "/work", "/work/01-jump", "/writing", "/about", "/resume", "/contact", "/no-such-page"];

async function open(page: Page, theme: string, path = "/", mode = "light") {
  await page.addInitScript(([t, m]) => {
    localStorage.setItem("ds-theme-name", t!);
    localStorage.setItem("ds-theme", m!);
  }, [theme, mode]);
  await page.goto(path);
  await expect(page.locator(`html[data-hydrated][data-theme-name="${theme}"]`)).toBeAttached();
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const theme of THEMES) {
  test.describe(theme, () => {
    test("every page has one h1, its own ground, no error and no sideways scroll at 320 px", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.setViewportSize({ width: 320, height: 700 });
      for (const path of PAGES) {
        await open(page, theme, path);
        await expect(page.getByRole("heading", { level: 1 }), path).toHaveCount(1);
        await expect.poll(() => sideways(page), path).toBe(0);
      }
      expect(errors).toEqual([]);
    });

    test("links, buttons and fields of the home page are large enough to hit", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await open(page, theme);
        const small = await page.locator("main").locator("a, button:not([aria-hidden] *), select, input").evaluateAll((all) =>
          all.filter((e) => e.checkVisibility() && !e.closest("[inert]") && !e.closest(".xr-plate") && !e.closest(".qr-tiles")).map((e) => `${e.textContent?.trim()}: ${Math.round(e.getBoundingClientRect().height)}`).filter((s) => Number(s.split(": ").at(-1)) < 40),
        );
        expect(small).toEqual([]);
      }
    });

    test("with reduced motion nothing moves by itself", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, theme);
      // Live system still counts its requests, in words; its picture rests.
      const picture = page.locator(theme === "live-system" ? ".ls-stage canvas" : "main section").first();
      await page.waitForTimeout(600);
      const before = await picture.screenshot();
      await page.waitForTimeout(1200);
      expect((await picture.screenshot()).equals(before)).toBe(true);
    });
  });
}

test.describe("live system", () => {
  const log = (page: Page) => page.getByRole("list", { name: "My career as commits, newest first" });

  test("the résumé is a commit log with HEAD and a freelance branch", async ({ page }) => {
    await open(page, "live-system");
    const rows = log(page).getByRole("listitem");
    await expect(rows).toHaveCount(9);
    await expect(rows.first()).toContainText("HEAD, main");
    await expect(rows.filter({ hasText: "freelance" })).toHaveCount(1);
    await expect(rows.first().getByRole("link", { name: "Read the case study" })).toHaveAttribute("href", "/work/01-jump");
  });

  test("checking out a commit changes the system, the page's colour and the command", async ({ page }) => {
    await open(page, "live-system");
    await expect(page.locator("html")).toHaveAttribute("data-tone", "yellow");
    await log(page).getByRole("button", { name: /Build Editorial/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-tone", "coral");
    await expect(page.getByText(/^git checkout [0-9a-f]{7}$/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Switch off Editorial" })).toBeVisible();
    await page.keyboard.press("ArrowUp");
    await expect(page.locator("html")).toHaveAttribute("data-tone", "sand");
    await expect(log(page).getByRole("button", { name: /camera shop/ })).toBeFocused();
  });

  test("a server that has no stand-in loses requests, and comes back", async ({ page }) => {
    test.setTimeout(45_000);
    await open(page, "live-system");
    await log(page).getByRole("button", { name: /Build Editorial/ }).click();
    await page.getByRole("slider", { name: "Traffic" }).fill("10");
    await expect(page.locator(".ls-panel__count").first()).not.toHaveText("0 answered", { timeout: 15_000 });
    await page.getByRole("button", { name: "Switch off Editorial" }).click();
    const news = page.locator(".ls-panel").getByRole("status");
    await expect(news).toHaveText("Editorial is off, and nothing can take over.");
    await expect(page.locator(".ls-panel__count").last()).not.toHaveText("0 lost", { timeout: 10_000 });
    await expect(news).toHaveText("Editorial is back.", { timeout: 10_000 });
  });

  test("an outage is announced once and summed up once", async ({ page }) => {
    test.setTimeout(45_000);
    await open(page, "live-system");
    const news = page.locator(".ls-panel").getByRole("status");
    await news.evaluate((e) => {
      const said: string[] = [];
      Object.assign(window, { said });
      new MutationObserver(() => said.push(e.textContent!)).observe(e, { childList: true, characterData: true, subtree: true });
    });
    await page.getByRole("button", { name: "Cause an outage" }).click();
    await expect(news).toHaveText(/^Outage over/, { timeout: 25_000 });
    expect(await page.evaluate(() => (window as unknown as { said: string[] }).said)).toHaveLength(2);
  });

  test("today another server takes over, and the picture can be paused", async ({ page }) => {
    await open(page, "live-system");
    await expect(page.getByRole("button", { name: "Switch off API" })).toBeVisible();
    // At once: the servers are still starting.
    await page.getByRole("button", { name: "Switch off API" }).click();
    await expect(page.locator(".ls-panel").getByRole("status")).toHaveText("API: one server is off, another takes over.");
    // The system has risen and the colour of the page has settled.
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    const canvas = page.locator(".ls-stage canvas");
    const still = await canvas.screenshot();
    await page.waitForTimeout(700);
    expect((await canvas.screenshot()).equals(still)).toBe(true);
  });

  test("leaves no colour behind on another page", async ({ page }) => {
    await open(page, "live-system");
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Work" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Work" })).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-tone");
  });
});

test.describe("x-ray", () => {
  test("opens by itself, picks a layer, sends a request and closes again", async ({ page }) => {
    await open(page, "x-ray");
    const pull = page.getByRole("slider", { name: "Pull apart" });
    await expect(pull).toHaveValue("100", { timeout: 8000 });
    await page.getByRole("button", { name: "Data", exact: true }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Data" })).toBeVisible();
    await expect(page.locator(".xr-home__skills")).toContainText("MySQL");
    await page.getByRole("button", { name: "Send a request through" }).click();
    await expect(page.locator(".xr-plate--platform.is-lit")).toBeAttached();
    await expect(page.locator(".xr-plate.is-lit")).toHaveCount(0, { timeout: 5000 });
    await pull.fill("0");
    await expect(page.locator(".xr-home__side")).toHaveAttribute("inert");
  });

  test("turns with the mouse without opening a link, and a click opens it", async ({ page }) => {
    await open(page, "x-ray");
    await expect(page.getByRole("slider", { name: "Pull apart" })).toHaveValue("100", { timeout: 8000 });
    const view = page.locator(".xr-home .xr-view");
    const turn = () => view.evaluate((e) => e.style.getPropertyValue("--xr-turn"));
    const [before, card] = [await turn(), (await page.locator(".xr-page__card").first().boundingBox())!];
    const [x, y] = [card.x + card.width / 2, card.y + card.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 120, y, { steps: 6 });
    await page.mouse.up();
    expect(await turn()).not.toBe(before);
    await expect(page).toHaveURL(/\/$/);
    // The click that ends a drag opens nothing, and a busy computer takes a moment to be done with it.
    await expect(page.locator(".xr-home .is-dragging")).toHaveCount(0);
    // By hand: Playwright's own click point is wrong on a surface that is turned in 3D.
    const turned = (await page.locator(".xr-page__card").first().boundingBox())!;
    await page.mouse.click(turned.x + turned.width / 2, turned.y + turned.height / 2);
    await expect(page).toHaveURL(/\/work\/01-jump$/);
  });

  test("on a phone with reduced motion a layer can be picked before the page is open", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page, "x-ray");
    await page.getByRole("button", { name: "Data", exact: true }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Data" })).toBeVisible();
    await expect(page.getByRole("slider", { name: "Pull apart" })).toHaveValue("100");
  });

  test("with reduced motion the page stays whole until it is pulled", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "x-ray");
    await page.waitForTimeout(2000);
    const pull = page.getByRole("slider", { name: "Pull apart" });
    await expect(pull).toHaveValue("0");
    await pull.focus();
    await page.keyboard.press("End");
    await expect(page.getByRole("heading", { level: 2, name: "Five layers, one engineer" })).toBeVisible();
  });
});

test.describe("bug hunt", () => {
  test("a squashed bug gives the letter back", async ({ page }) => {
    await open(page, "bug-hunt");
    await expect(page.getByRole("heading", { level: 2, name: "6 open issues" })).toBeVisible();
    const thief = page.locator(".bh-bug").first();
    await expect(page.locator(".bh-name .is-gone")).toHaveText("M");
    await thief.dispatchEvent("click");
    await expect(page.locator(".bh-name .is-gone")).toHaveCount(0);
    await expect(page.locator(".bh-splat__message")).toHaveText("fix: put the M back");
    await expect(page.getByRole("heading", { level: 2, name: "5 open issues" })).toBeVisible();
  });

  test("the list fixes everything by keyboard, and a deploy on a Friday brings more", async ({ page }) => {
    await open(page, "bug-hunt");
    await page.getByRole("button", { name: "Fix: The M is missing" }).focus();
    for (let i = 0; i < 6; i++) await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 2, name: "No known bugs" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Deploy on a Friday" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 2, name: "8 open issues" })).toBeVisible();
    await expect(page.locator(".bh-issues li button").first()).toBeFocused();
  });

  test("a page that was repaired stays so, and so does the next one", async ({ page }) => {
    await open(page, "bug-hunt", "/work");
    await expect(page.locator("html")).toHaveAttribute("data-broken", "title logo menu");
    for (let i = 0; i < 3; i++) await page.locator(".bh-issues li button").first().click();
    await expect(page.locator("html")).toHaveAttribute("data-broken", "");
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "About" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "About" })).toBeVisible();
    await expect(page.getByText("No known bugs", { exact: true }).first()).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-broken", "");
  });
});

test.describe("query", () => {
  const answer = (page: Page) => page.locator(".qr-query__answer");

  test("answers a changed query, and a ready-made one", async ({ page }) => {
    await open(page, "query");
    await expect(answer(page)).toHaveText(/^\d+ rows$/);
    const all = await answer(page).innerText();
    await page.getByLabel("From year").selectOption("2021");
    await expect(answer(page)).not.toHaveText(all);
    await page.getByRole("button", { name: "What have you used most?" }).click();
    await expect(page.locator(".qr-label").first()).toContainText("JavaScript");
    await expect(page.getByLabel("Group by")).toHaveValue("technology");
    await page.getByRole("button", { name: "Everything" }).click();
    await expect(answer(page)).toHaveText(all);
  });

  test("a tile shows every job that used it, and the arrow keys go from tile to tile", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "query");
    await expect(page.locator(".qr-tiles.is-placed")).toBeAttached();
    await page.getByRole("button", { name: /^Docker, Cox/ }).click();
    await expect(answer(page)).toHaveText(/^Docker: \d jobs$/);
    const jobs = await page.locator(".qr-tile.is-picked").count();
    await expect(page.locator(".qr-threads path")).toHaveCount(jobs - 1);
    await expect(page.locator('.qr-tile[tabindex="0"]')).toHaveCount(1);
    const name = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
    const before = await name();
    await page.keyboard.press("ArrowRight");
    await expect.poll(name).not.toBe(before);
  });

  test("a project shows who else uses its stack", async ({ page }) => {
    await open(page, "query", "/work/03-gofan");
    const mark = page.locator(".qr-mark");
    await mark.getByRole("button", { name: "Docker", exact: true }).click();
    await expect(mark.getByRole("link")).toHaveCount(3);
    await mark.getByRole("link", { name: "Jump" }).click();
    await expect(page).toHaveURL(/\/work\/01-jump$/);
  });
});
