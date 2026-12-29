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
