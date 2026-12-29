import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./themeReady";

test("the hero says what to do before it has finished typing", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  const hero = page.locator("main section").first();
  await expect(hero.getByText("10+ years")).toHaveCount(0); // the terminal's last words
  await expect(hero.getByRole("link", { name: "Read my résumé" })).toBeInViewport({ ratio: 1 });
  await expect(hero.getByRole("link", { name: "Read my résumé" })).toHaveAttribute("href", "/resume");
  await expect(hero.getByRole("link", { name: "See selected work" })).toHaveAttribute("href", "/work");
  await expect(hero.getByText("Open to senior and staff roles, remote or in Atlanta")).toBeVisible();
});

for (const mode of ["dark", "light"] as const) {
  test(`the hero's button is readable under the mouse too (${mode})`, async ({ page }) => {
    await page.addInitScript((m) => localStorage.setItem("ds-theme", m), mode);
    await page.goto("/");
    const button = page.getByRole("link", { name: "Read my résumé" });
    await button.hover();
    const { violations } = await new AxeBuilder({ page }).include('main section:first-of-type a[href="/resume"]').analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });
}

test("the email opens a mail program, and a button of its own copies it", async ({ context, page }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/contact");
  await expect(page.locator("main").getByRole("link", { name: "hello@digitalseraph.com" })).toHaveAttribute("href", "mailto:hello@digitalseraph.com");
  await page.locator("main").getByRole("button", { name: "Copy hello@digitalseraph.com" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("hello@digitalseraph.com");
  await expect(page.locator("main").getByRole("status")).toHaveText("copied");
  await expect(page.locator("main").getByRole("button", { name: "Copy hello@digitalseraph.com" })).toHaveText("copied");
});

for (const width of [1280, 390]) {
  test(`no tag runs out of its card at ${width} px, however long it is`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/work");
    const cards = page.locator("main a[href^='/work/']");
    await expect(cards).not.toHaveCount(0);
    const outside = await cards.evaluateAll((all) => all.flatMap((card) => {
      const tags = [...card.querySelectorAll<HTMLElement>("span.border")];
      tags[0]!.textContent = "AnUnbrokenNameThatIsMuchLongerThanAnyCardIsWideOnAnyScreenOfAnySize".repeat(2);
      const edge = card.getBoundingClientRect().right - parseFloat(getComputedStyle(card).paddingRight);
      return tags.filter((tag) => tag.getBoundingClientRect().right > edge + 1 || tag.scrollWidth > tag.clientWidth + 1).map((tag) => tag.textContent);
    }));
    expect(outside).toEqual([]);
  });
}

test("section labels do not type themselves, and nothing follows the mouse", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("$ ls work/ --featured")).toBeAttached();
  await expect(page.getByText("$ contact", { exact: true })).toBeAttached();
  await page.mouse.move(400, 300);
  await expect(page.locator(".cursor-glow")).toHaveCount(0);
});

test("on a phone the terminal's output starts right below the commands", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/resume");
  const commands = (await page.getByRole("button", { name: "whoami" }).boundingBox())!;
  const output = (await page.getByRole("log").boundingBox())!;
  expect(output.y - (commands.y + commands.height)).toBeLessThan(80);
});

for (const [width, height] of [[844, 390], [320, 640], [1280, 600]] as const) {
  test(`the hero's lines and the scroll hint keep apart at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" }); // all lines are there at once
    await page.goto("/");
    const hero = page.locator("main section").first();
    const bar = (await page.getByRole("navigation", { name: "Primary" }).first().boundingBox())!;
    const top = (await hero.getByText("~/digitalseraph.com · online").boundingBox())!;
    const link = (await hero.getByRole("link", { name: "See selected work" }).boundingBox())!;
    const hint = (await hero.locator(".scroll-hint").boundingBox())!;
    expect(top.y - (bar.y + bar.height)).toBeGreaterThanOrEqual(16);
    expect(hint.y - (link.y + link.height)).toBeGreaterThanOrEqual(16);
  });
}

for (const [path, name] of [["/", null], ["/about", "about"], ["/work", "work"], ["/work/01-jump", "work"], ["/resume", "resume"], ["/contact", "contact"]] as const) {
  test(`the menus mark ${name ?? "nothing"} as the current page on ${path}`, async ({ page }) => {
    await page.goto(path);
    const bar = page.getByRole("navigation", { name: "Primary" }).first();
    await expect(bar.locator("li a[aria-current='page']")).toHaveText(name ? [name] : []);
    const accent = await bar.getByText("~/digitalseraph.com").evaluate((e) => getComputedStyle(e).color);
    const green = await bar.locator("li a").evaluateAll((all, c) => all.filter((a) => getComputedStyle(a).color === c).map((a) => a.textContent), accent);
    expect(green).toEqual(name ? [name] : []);

    await page.setViewportSize({ width: 390, height: 800 });
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    const menu = page.getByRole("dialog");
    await expect(menu).toBeVisible();
    await expect(menu.locator("a[aria-current='page']")).toHaveCount(name ? 1 : 0);
    // Not by colour alone.
    const underlined = await menu.locator("li a > span:last-child").evaluateAll((all) => all.filter((e) => getComputedStyle(e).textDecorationLine === "underline").length);
    expect(underlined).toBe(name ? 1 : 0);
  });
}

for (const width of [390, 1280]) {
  test(`links and buttons are large enough to hit at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/", "/about", "/work", "/work/01-jump", "/writing", "/resume", "/contact", "/no-such-page"]) {
      await page.goto(path);
      const small = await page.evaluate(() => {
        const seen = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== "hidden"; };
        const height = (e: Element) => Math.round(e.getBoundingClientRect().height);
        const name = (e: Element) => `${(e.getAttribute("aria-label") ?? e.textContent)!.trim().slice(0, 30)}: ${height(e)}`;
        const all = [...document.querySelectorAll("a[href], button")].filter(seen);
        const isMenu = (e: Element) => e.closest("nav[aria-label='Primary'], footer") !== null;
        return [
          ...all.filter((e) => isMenu(e) && height(e) < 44),
          // A link in running text may be as high as its line.
          ...all.filter((e) => !isMenu(e) && !e.closest("p, .prose") && height(e) < 24),
        ].map(name);
      });
      expect(small, path).toEqual([]);
    }
  });
}

test("on a phone a section's link stays on one line and its title is set close", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/");
  const link = page.getByRole("link", { name: "view all" });
  expect(await link.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; })).toBe(1);
  const ratio = await page.getByRole("heading", { name: "interactive résumé" }).evaluate((e) => { const s = getComputedStyle(e); return parseFloat(s.lineHeight) / parseFloat(s.fontSize); });
  expect(ratio).toBeLessThanOrEqual(1.15);
});

test("everything in the phone menu is large enough to hit", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open navigation menu" }).click();
  const heights = await page.getByRole("dialog").locator("a, button").evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().height)));
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
});

test("the focus ring of the top bar is on the screen all round", async ({ page }) => {
  await page.goto("/");
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("Tab");
    const ring = await page.evaluate(() => {
      const e = document.activeElement!, s = getComputedStyle(e);
      return e.closest("nav[aria-label='Primary']") ? e.getBoundingClientRect().top - parseFloat(s.outlineOffset) - parseFloat(s.outlineWidth) : 0;
    });
    expect(ring).toBeGreaterThanOrEqual(0);
  }
});

for (const path of ["/", "/work"]) {
  test(`the project cards of a row on ${path} are equally high`, async ({ page }) => {
    await page.goto(path);
    const boxes = await page.locator("main .card-tilt > a").evaluateAll((all) => all.slice(0, 3).map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(boxes).toHaveLength(3);
    expect(new Set(boxes).size).toBe(1);
  });
}
