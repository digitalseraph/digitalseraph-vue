import { test, expect, type Page } from "@playwright/test";

async function openDeparturesBoard(page: Page, path = "/") {
  await page.addInitScript(() => localStorage.setItem("ds-theme-name", "departures-board"));
  await page.goto(path);
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await expect(page.locator("html[data-theme-name='departures-board']")).toBeAttached();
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

test.describe("departures board", () => {
  test("applies the theme, Geist body, mono wordmark and the skip link", async ({ page }) => {
    await openDeparturesBoard(page);
    const body = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(body.startsWith('Geist')).toBe(true);
    const mark = await page.locator("header a[href='/']").evaluate((el) => getComputedStyle(el).fontFamily);
    expect(mark.startsWith('"Martian Mono"')).toBe(true);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  });

  test("renders the primary nav with the current page marked", async ({ page }) => {
    await openDeparturesBoard(page, "/work");
    const nav = page.getByRole("navigation", { name: "Primary" });
    await expect(nav.getByRole("link")).toHaveText(["Work", "Writing", "Résumé", "About", "Contact"]);
    await expect(nav.getByRole("link", { name: "Work" })).toHaveAttribute("aria-current", "page");
  });

  test("Ctrl+K opens nothing", async ({ page }) => {
    await openDeparturesBoard(page);
    for (const chord of ["Control+K", "Meta+K"]) {
      await page.keyboard.press(chord);
      await page.waitForTimeout(200);
      await expect(page.getByRole("dialog", { name: "Command palette" })).toHaveCount(0);
    }
  });

  test("picker opens, Escape returns focus, Living type swaps without reload", async ({ page }) => {
    await openDeparturesBoard(page);
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));
    const trigger = page.getByRole("button", { name: "Theme" });
    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitemradio", { name: "Living type" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await page.keyboard.press("ArrowDown");
    await page.getByRole("menuitemradio", { name: "Living type" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme-name", "living-type");
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  for (const width of [768, 800, 840, 1024]) {
    test(`header stays on one line without overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openDeparturesBoard(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const boxes = await page.locator(".db-header__bar > *").evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0),
      );
      expect(boxes.length).toBeGreaterThanOrEqual(3);
      boxes.slice(1).forEach((box, i) => expect(boxes[i]!.right).toBeLessThanOrEqual(box.left));
      expect(boxes.at(-1)!.right).toBeLessThanOrEqual(width);
      // The wordmark must not wrap (flex would shrink it to two lines without overflowing).
      const lines = await page.locator(".db-header .db-wordmark").evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return new Set(Array.from(range.getClientRects(), (r) => Math.round(r.top))).size;
      });
      expect(lines).toBe(1);
    });
  }

  for (const width of [320, 390]) {
    test.describe(`home at ${width}px`, () => {
      test.use({ viewport: { width, height: 800 }, reducedMotion: "no-preference" });

      test("no sideways scroll, 44px hero buttons, the opening done by 1500ms", async ({ page }) => {
        await openDeparturesBoard(page);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        for (const name of ["View résumé", "Email me"]) {
          // Not boundingBox(): while something moves it is off by a rounding error (43.99997).
          const link = page.locator(".db-hero").getByRole("link", { name, exact: true });
          expect(await link.evaluate((el: HTMLElement) => el.offsetHeight)).toBeGreaterThanOrEqual(44);
        }
        // The opening's animations must all be scheduled to end by 1500ms. Read from the styles, not
        // from getAnimations(), which no longer lists them once they are done on a busy machine.
        const endTimes = await page.locator(".db-hero").evaluate((hero) =>
          [hero, ...hero.querySelectorAll("*")]
            .map((el) => getComputedStyle(el))
            .filter((style) => style.animationName !== "none")
            .map((style) => 1000 * (parseFloat(style.animationDelay) + parseFloat(style.animationDuration))),
        );
        expect(endTimes.length).toBeGreaterThan(0);
        endTimes.forEach((end) => expect(end).toBeLessThanOrEqual(1500));
      });
    });
  }

  test("home: picking a skill group flips its board in", async ({ page }) => {
    await openDeparturesBoard(page);
    const group = page.getByRole("group", { name: "Skill group" });
    await group.getByRole("radio", { name: "Testing" }).check();
    const region = page.getByRole("region", { name: "Testing" });
    await expect(region).toBeVisible();
    await expect(region.locator(".db-board[data-enter]")).toBeAttached();
  });

  test("work: index renders rows and detail shows the project", async ({ page }) => {
    await openDeparturesBoard(page, "/work");
    await expect(page.getByRole("heading", { level: 1, name: "Work" })).toBeVisible();
    expect(await page.locator("a.db-row").count()).toBeGreaterThanOrEqual(5);
    await openDeparturesBoard(page, "/work/01-jump");
    await expect(page.getByRole("heading", { level: 1, name: "Jump" })).toBeVisible();
    await expect(page.getByText("Stack", { exact: true })).toBeVisible();
  });

  test("writing: index shows the empty state when nothing is published", async ({ page }) => {
    await openDeparturesBoard(page, "/writing");
    await expect(page.getByRole("heading", { level: 1, name: "Writing" })).toBeVisible();
    await expect(page.getByText("No posts yet.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2 })).toHaveCount(0);
  });

  test("work detail: ArrowLeft and ArrowRight step through projects", async ({ page }) => {
    await openDeparturesBoard(page, "/work/02-thrivee");
    // The sibling rows mean the index has loaded and the key handler is attached.
    await expect(page.getByRole("link", { name: /Previous project/ })).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(page).toHaveURL(/\/work\/03-gofan$/);
    // The URL changes before the new project loads; wait for its own siblings, not the old page's.
    await expect(page.getByRole("link", { name: /Previous project/ })).toHaveAttribute("href", "/work/04-trpz");
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/\/work\/02-thrivee$/);
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("links change to the accent colour on hover", async ({ page }) => {
      await openDeparturesBoard(page, "/work/01-jump");
      for (const link of [page.getByRole("link", { name: "Live site" }), page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Writing" })]) {
        const colour = () => link.evaluate((el) => getComputedStyle(el).color);
        const before = await colour();
        await link.hover();
        await expect.poll(colour).not.toBe(before);
        const accent = await accentColour(page);
        expect(await colour()).toBe(accent);
      }
    });

    test("row titles change to the accent colour on hover", async ({ page }) => {
      await openDeparturesBoard(page, "/work");
      const row = page.locator("a.db-row").first();
      const title = row.locator(".m-row__title");
      await row.hover();
      const accent = await accentColour(page);
      await expect.poll(() => title.evaluate((el) => getComputedStyle(el).color)).toBe(accent);
    });
  });

  test("long single-word name wraps tile by tile instead of overflowing at 320px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await openDeparturesBoard(page);
    // Grow the name's first word to 16 tiles, as a long board name would.
    await page.locator(".db-board__row--name .db-board__word").first().evaluate((word) => {
      const tile = word.firstElementChild!;
      while (word.children.length < 16) word.append(tile.cloneNode(true));
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test("forced colors: the checked stack face differs from an unchecked one", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await openDeparturesBoard(page);
    const group = page.getByRole("group", { name: "Skill group" });
    await group.getByRole("radio", { name: "Testing" }).check();
    const face = (name: string) => group.locator("label", { hasText: name }).locator(".db-stack__face");
    const bg = (name: string) => face(name).evaluate((el) => getComputedStyle(el).backgroundColor);
    const others = await group.locator(".db-stack__face").allInnerTexts();
    const other = others.find((t) => t !== "Testing")!;
    expect(await bg("Testing")).not.toBe(await bg(other));
  });

  test("about: board h1 and the about body", async ({ page }) => {
    await openDeparturesBoard(page, "/about");
    await expect(page.getByRole("heading", { level: 1, name: "About" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "What I bring to a team" })).toBeVisible();
  });

  test("contact: email link, Copy email says Copied, GitHub and LinkedIn", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openDeparturesBoard(page, "/contact");
    await expect(page.getByRole("heading", { level: 1, name: "Contact" })).toBeVisible();
    await expect(page.getByRole("link", { name: /@/ }).first()).toHaveAttribute("href", /^mailto:/);
    await page.getByRole("button", { name: "Copy email" }).click();
    await expect(page.locator(".db-contact__status")).toHaveText("Copied");
    await expect(page.locator(".db-contact__status")).toHaveText("", { timeout: 4000 });
    await expect(page.getByRole("link", { name: "GitHub" }).last()).toBeVisible();
    await expect(page.getByRole("link", { name: "LinkedIn" }).last()).toBeVisible();
  });

  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    test.describe(`contact hover colour (${reducedMotion})`, () => {
      test.use({ reducedMotion, hasTouch: false });

      test("the email link takes the accent colour on hover", async ({ page }) => {
        await openDeparturesBoard(page, "/contact");
        const email = page.locator(".db-contact__email");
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

  test("résumé: name h1, one row per role, skills as a dl, hidden in print in favour of the print view", async ({ page }) => {
    await openDeparturesBoard(page, "/resume");
    await expect(page.getByRole("heading", { level: 1, name: "David Miller" })).toBeVisible();
    expect(await page.locator(".db-resume__role").count()).toBeGreaterThanOrEqual(5);
    await expect(page.locator(".db-resume dl dt").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Download PDF" })).toBeVisible();
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".db-resume")).toBeHidden();
    await expect(page.locator(".print-view")).toBeVisible();
  });

  test("résumé: a fresh direct load styles the role rows as a grid with the board font", async ({ page }) => {
    await openDeparturesBoard(page, "/resume");
    const row = page.locator(".db-resume__role").first();
    await expect(row).toBeVisible();
    expect(await row.evaluate((el) => getComputedStyle(el).display)).toBe("grid");
    const font = await row.locator("h3").evaluate((el) => getComputedStyle(el).fontFamily);
    expect(font.startsWith('"Martian Mono"')).toBe(true);
  });

  test("404: a direct load of a missing URL is themed, has one h1 and links Home", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ds-theme-name", "departures-board"));
    await page.goto("/nope");
    await expect(page.locator("html[data-theme-name='departures-board']")).toBeAttached();
    await expect(page.getByRole("heading", { level: 1, name: "This page doesn't exist." })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(font.startsWith("Geist")).toBe(true);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("html[data-theme-name='departures-board']")).toBeAttached();
  });

  test.describe("phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("Menu opens a dialog and Escape returns focus", async ({ page }) => {
      await openDeparturesBoard(page);
      const button = page.getByRole("button", { name: "Menu" });
      await button.click();
      await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCount(0);
      await expect(button).toBeFocused();
    });
  });
});
