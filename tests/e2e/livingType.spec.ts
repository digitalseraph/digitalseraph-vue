import { test, expect, type Page } from "@playwright/test";

async function openLivingType(page: Page, path = "/") {
  await page.addInitScript(() => localStorage.setItem("ds-theme-name", "living-type"));
  await page.goto(path);
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await expect(page.locator("html[data-theme-name='living-type']")).toBeAttached();
}

/** The resolved --accent colour, read through a probe element. */
const accentColour = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.color = "var(--accent)";
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });

test.describe("living type", () => {
  test("applies the theme, its body font and the skip link", async ({ page }) => {
    await openLivingType(page);
    const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(font.startsWith('"Bricolage Grotesque"')).toBe(true);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  });

  test("renders the primary nav with the current page marked", async ({ page }) => {
    await openLivingType(page, "/work");
    const nav = page.getByRole("navigation", { name: "Primary" });
    await expect(nav.getByRole("link")).toHaveText(["Work", "Writing", "Résumé", "About", "Contact"]);
    await expect(nav.getByRole("link", { name: "Work" })).toHaveAttribute("aria-current", "page");
  });

  test("Ctrl+K opens nothing", async ({ page }) => {
    await openLivingType(page);
    for (const chord of ["Control+K", "Meta+K"]) {
      await page.keyboard.press(chord);
      // A palette would mount within a frame or two; give it time so a count of 0 means something.
      await page.waitForTimeout(200);
      await expect(page.getByRole("dialog", { name: "Command palette" })).toHaveCount(0);
    }
  });

  test("mode toggle flips the page palette", async ({ page }) => {
    await openLivingType(page);
    await page.getByRole("button", { name: "Switch to light mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("button", { name: "Switch to dark mode" })).toHaveAttribute("aria-pressed", "true");
  });

  test("picker opens with ArrowDown, Escape returns focus, Default swaps without reload", async ({ page }) => {
    await openLivingType(page);
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));
    const trigger = page.getByRole("button", { name: "Theme" });
    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitemradio", { name: "Living type" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await page.keyboard.press("ArrowDown");
    await page.getByRole("menuitemradio", { name: "Default", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme-name", "default");
    await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "work" })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test("home: hero buttons are at least 44px tall", async ({ page }) => {
    await openLivingType(page);
    for (const name of ["View résumé", "Email me"]) {
      const box = await page.getByRole("link", { name, exact: true }).first().boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName("David Miller");
  });

  test("work: index renders rows and detail shows the project", async ({ page }) => {
    await openLivingType(page, "/work");
    await expect(page.getByRole("heading", { level: 1, name: "Work" })).toBeVisible();
    expect(await page.locator("a.lt-row").count()).toBeGreaterThanOrEqual(5);
    await openLivingType(page, "/work/01-jump");
    await expect(page.getByRole("heading", { level: 1, name: "Jump" })).toBeVisible();
    await expect(page.getByText("Stack", { exact: true })).toBeVisible();
  });

  test("work detail: ArrowLeft and ArrowRight step through projects", async ({ page }) => {
    await openLivingType(page, "/work/02-thrivee");
    // The sibling rows mean the index has loaded and the key handler is attached.
    await expect(page.getByRole("link", { name: /Previous project/ })).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(page).toHaveURL(/\/work\/03-gofan$/);
    // The URL changes before the new project loads; wait for its own siblings, not the old page's.
    await expect(page.getByRole("link", { name: /Previous project/ })).toHaveAttribute("href", "/work/04-trpz");
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/\/work\/02-thrivee$/);
  });

  // Production has no published posts (drafts are excluded), so the generated build shows the empty state.
  test("writing: index shows the empty state when no posts are published", async ({ page }) => {
    await openLivingType(page, "/writing");
    await expect(page.getByRole("heading", { level: 1, name: "Writing" })).toBeVisible();
    await expect(page.getByText("No posts yet.")).toBeVisible();
    await expect(page.locator("a.lt-row")).toHaveCount(0);
  });

  test("about: h1 and the about body", async ({ page }) => {
    await openLivingType(page, "/about");
    await expect(page.getByRole("heading", { level: 1, name: "About" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "What I bring to a team" })).toBeVisible();
  });

  test("contact: email link, copy pill says Copied, GitHub and LinkedIn", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openLivingType(page, "/contact");
    await expect(page.getByRole("heading", { level: 1, name: "Contact" })).toBeVisible();
    await expect(page.getByRole("link", { name: /@/ }).first()).toHaveAttribute("href", /^mailto:/);
    await page.getByRole("button", { name: "Copy email" }).click();
    await expect(page.locator(".lt-contact__status")).toHaveText("Copied");
    await expect(page.locator(".lt-contact__status")).toHaveText("", { timeout: 4000 });
    await expect(page.getByRole("link", { name: "GitHub" }).last()).toBeVisible();
    await expect(page.getByRole("link", { name: "LinkedIn" }).last()).toBeVisible();
  });

  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    test.describe(`link hover colour (${reducedMotion})`, () => {
      test.use({ reducedMotion, hasTouch: false });

      test("contact: the email link takes the accent colour on hover", async ({ page }) => {
        await openLivingType(page, "/contact");
        const email = page.locator(".lt-contact__email");
        const colour = () => email.evaluate((el) => getComputedStyle(el).color);
        const rest = await colour();
        await email.hover();
        await expect.poll(colour).not.toBe(rest);
        const accent = await page.evaluate(() => {
          const probe = document.createElement("i");
          probe.style.color = "var(--accent)";
          document.body.append(probe);
          const c = getComputedStyle(probe).color;
          probe.remove();
          return c;
        });
        await expect.poll(colour).toBe(accent);
      });
    });
  }

  test("résumé: name h1, one h3 per role, skills as a dl, hidden in print in favour of the print view", async ({ page }) => {
    await openLivingType(page, "/resume");
    await expect(page.getByRole("heading", { level: 1, name: "David Miller" })).toBeVisible();
    expect(await page.locator(".lt-resume h3").count()).toBeGreaterThanOrEqual(5);
    await expect(page.locator(".lt-resume dl dt").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Download PDF" })).toBeVisible();
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".lt-resume")).toBeHidden();
    await expect(page.locator(".print-view")).toBeVisible();
  });

  test("404: a direct load of a missing URL is themed, has one h1 and links Home", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ds-theme-name", "living-type"));
    await page.goto("/nope");
    await expect(page.locator("html[data-theme-name='living-type']")).toBeAttached();
    await expect(page.getByRole("heading", { level: 1, name: "This page doesn't exist." })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(font.startsWith('"Bricolage Grotesque"')).toBe(true);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 1, name: "David Miller" })).toBeVisible();
  });

  test.describe("with motion and a fine pointer", () => {
    test.use({ reducedMotion: "no-preference", hasTouch: false });

    test("home: hero buttons still step on hover and press after the entrance", async ({ page }) => {
      await openLivingType(page);
      const button = page.getByRole("link", { name: "View résumé", exact: true });
      // The entrance ends by 1.07s; nothing may hold its end transform after that.
      await expect.poll(() => button.evaluate((el) => el.getAnimations().length)).toBe(0);
      const transform = () => button.evaluate((el) => getComputedStyle(el).transform);
      const rest = await transform();
      await button.hover();
      await expect.poll(transform).not.toBe(rest);
      const hovered = await transform();
      await page.mouse.down();
      await expect.poll(transform).not.toBe(hovered);
      await page.mouse.up();
    });
  });

  test("home: the weight slider sets the specimen weight", async ({ page }) => {
    await openLivingType(page);
    const slider = page.getByRole("slider", { name: "Type weight" });
    await slider.fill("300");
    await expect(page.locator("#stack")).toHaveAttribute("style", /--lt-specimen-wght:\s*300/);
  });

  test.describe("narrow screens", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("Menu opens a dialog, Escape closes it and returns focus", async ({ page }) => {
      await openLivingType(page);
      const trigger = page.getByRole("button", { name: "Menu" });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "Menu" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("link").first()).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });

    test("Menu keeps Tab inside and closes on navigation", async ({ page }) => {
      await openLivingType(page);
      await page.getByRole("button", { name: "Menu" }).click();
      const dialog = page.getByRole("dialog", { name: "Menu" });
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press("Tab");
        expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      }
      await dialog.getByRole("link", { name: "About" }).click();
      await expect(page).toHaveURL(/\/about$/);
      await expect(dialog).toHaveCount(0);
    });

    test("home has no sideways scroll at 390px", async ({ page }) => {
      await openLivingType(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  });

  test.describe("320px", () => {
    test.use({ viewport: { width: 320, height: 640 } });

    test("home has no sideways scroll at 320px", async ({ page }) => {
      await openLivingType(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    async function expectHoverAccent(page: Page, link: ReturnType<Page["locator"]>) {
      const colour = () => link.evaluate((el) => getComputedStyle(el).color);
      const before = await colour();
      await link.hover();
      await expect.poll(colour).not.toBe(before);
      expect(await colour()).toBe(await accentColour(page));
    }

    test("nav, home links and the project link change to the accent colour on hover", async ({ page }) => {
      await openLivingType(page);
      await expectHoverAccent(page, page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Writing" }));
      await expectHoverAccent(page, page.getByRole("link", { name: /All work/ }));
      await expectHoverAccent(page, page.locator(".lt-close__email"));
      await openLivingType(page, "/work/01-jump");
      await expectHoverAccent(page, page.getByRole("link", { name: "Live site" }));
    });

    test("row titles change to the accent colour on hover", async ({ page }) => {
      await openLivingType(page, "/work");
      const row = page.locator("a.lt-row").first();
      await row.hover();
      const accent = await accentColour(page);
      await expect.poll(() => row.locator(".m-row__title").evaluate((el) => getComputedStyle(el).color)).toBe(accent);
    });

    test("menu links change to the accent colour on hover at 390px", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await openLivingType(page);
      await page.getByRole("button", { name: "Menu" }).click();
      await expectHoverAccent(page, page.getByRole("navigation", { name: "Menu" }).getByRole("link").first());
    });
  });
});
