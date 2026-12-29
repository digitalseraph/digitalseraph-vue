import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./themeReady";

test("the hero says what to do before it has finished typing", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 10_000));
  const hero = page.locator("main section").first();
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
    await page.waitForTimeout(300); // its transition
    await expect(button).toHaveCSS("opacity", "1");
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
});

for (const width of [1280, 390]) {
  test(`no tag runs out of its card at ${width} px, however long it is`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/work");
    const cards = page.locator("main a[href^='/work/']");
    await expect(cards).not.toHaveCount(0);
    const outside = await cards.evaluateAll((all) => all.flatMap((card) => {
      const edge = card.getBoundingClientRect().right;
      return [...card.querySelectorAll("span")].filter((tag) => tag.getBoundingClientRect().right > edge).map((tag) => tag.textContent);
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
