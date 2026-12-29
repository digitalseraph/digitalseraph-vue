import { test, expect, holdThemeAssets } from "./themeReady";

// The résumé page renders two trees simultaneously: the on-screen terminal
// (inside a role="log" region) and a hidden .print-view that duplicates the
// content for print. Most of the terminal-behaviour tests scope their
// assertions to the log region so matches aren't ambiguous with the hidden
// print tree.
const terminal = (page: import("@playwright/test").Page) =>
  page.getByRole("log", { name: /résumé terminal output/i });

test.describe("résumé terminal", () => {
  test("auto-types whoami intro on load", async ({ page }) => {
    await page.goto("/resume");
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
  });

  test("sidebar click runs cat experience.md and renders all roles", async ({ page }) => {
    await page.goto("/resume");
    // Wait for the intro to finish; a fixed wait lets the click race it on slow CI.
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    await page
      .locator("nav button")
      .filter({ hasText: "cat experience.md" })
      .first()
      .click();
    await expect(terminal(page).getByText(/Cox Communications/).first()).toBeVisible();
    await expect(
      terminal(page).getByText(/Professional Photographic Resources/).first(),
    ).toBeVisible();
  });

  test("typing a command + Enter appends a buffer entry", async ({ page }) => {
    await page.goto("/resume");
    // Wait for the intro whoami to finish so typeInto has released the input
    // (fixed waits flake on slower CI hardware).
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    const input = page.getByRole("textbox", { name: /resume terminal prompt/i });
    await input.fill("contact");
    await input.press("Enter");
    await expect(terminal(page).getByText("hello@digitalseraph.com").first()).toBeVisible();
  });

  test("unknown command shows bash-style 'command not found'", async ({ page }) => {
    await page.goto("/resume");
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    const input = page.getByRole("textbox", { name: /resume terminal prompt/i });
    await input.fill("foobar");
    await input.press("Enter");
    await expect(terminal(page).getByText(/bash: foobar: command not found/)).toBeVisible();
  });

  test("a theme that is slow to load leaves the prompt free for typing", async ({ page }) => {
    await page.clock.install();
    await page.goto("/resume");
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    const release = await holdThemeAssets(page, "/resume");
    // Stop the page's clock, so the load cannot give up before fastForward below.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    const input = page.getByRole("textbox", { name: /resume terminal prompt/i });
    await input.fill("theme living-type");
    await input.press("Enter");
    await expect(input).toHaveValue("");
    await expect(terminal(page).getByText("theme: loading living-type...")).toBeVisible();

    await input.fill("hel");
    await page.clock.fastForward(30_000); // the load gives up
    await expect(terminal(page).getByText("theme: could not load living-type")).toBeVisible();
    await expect(terminal(page).getByText("theme: loading")).toHaveCount(0);
    await expect(page.getByText("Living type could not load.")).toHaveCount(0); // said once
    await expect(input).toHaveValue("hel");
    release();
  });

  test("clear empties the buffer", async ({ page }) => {
    await page.goto("/resume");
    // The intro whoami entry is in the buffer
    await expect(terminal(page).getByText(/David Miller/).first()).toBeVisible();
    const input = page.getByRole("textbox", { name: /resume terminal prompt/i });
    await input.fill("clear");
    await input.press("Enter");
    await expect(terminal(page).getByText(/David Miller/)).toHaveCount(0);
  });

  test("print view is the only visible content under print media", async ({ page }) => {
    await page.goto("/resume");
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    await page.emulateMedia({ media: "print" });
    // Nav should be hidden
    await expect(page.locator("nav").first()).toBeHidden();
    // Print view h1 visible
    await expect(page.locator(".print-view h1")).toContainText("David Miller");
  });

  test("reduced motion collapses typing instantly", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/resume");
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
  });

  test("ls projects/ lists all project slugs", async ({ page }) => {
    await page.goto("/resume");
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    const input = page.getByRole("textbox", { name: /resume terminal prompt/i });
    await input.fill("ls projects/");
    await input.press("Enter");
    for (const slug of ["01-jump", "02-thrivee", "03-gofan", "04-trpz", "05-editorial"]) {
      await expect(terminal(page).getByText(new RegExp(`${slug}\\.md`))).toBeVisible();
    }
  });

  test("grep Vue returns at least one highlighted match", async ({ page }) => {
    await page.goto("/resume");
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    const input = page.getByRole("textbox", { name: /resume terminal prompt/i });
    await input.fill("grep Vue");
    await input.press("Enter");
    await expect(terminal(page).locator("mark").first()).toBeVisible();
  });

  test("theme light flips <html> data-theme and persists through a reload", async ({ page }) => {
    await page.goto("/resume");
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    const input = page.getByRole("textbox", { name: /resume terminal prompt/i });
    await input.fill("theme light");
    await input.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    // Reset so later tests don't inherit light mode
    const input2 = page.getByRole("textbox", { name: /resume terminal prompt/i });
    await input2.fill("theme dark");
    await input2.press("Enter");
  });

  test("ArrowUp recalls the most recent command", async ({ page }) => {
    await page.goto("/resume");
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    const input = page.getByRole("textbox", { name: /resume terminal prompt/i });
    await input.fill("contact");
    await input.press("Enter");
    await expect(terminal(page).getByText("hello@digitalseraph.com").first()).toBeVisible();
    await input.press("ArrowUp");
    await expect(input).toHaveValue("contact");
  });

  test("first-run tip shows once per session, not on reload", async ({ page }) => {
    await page.goto("/resume");
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    // Tip appears after intro
    await expect(terminal(page).getByText(/tip: type 'help'/)).toBeVisible();

    // Reload — tip should NOT reappear (sessionStorage persists across reloads in same tab).
    // Reduced motion drops the tip delay to 0, so any tip would land before the
    // output of a command run after the intro.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    const input = page.getByRole("textbox", { name: /resume terminal prompt/i });
    await input.fill("contact");
    await input.press("Enter");
    await expect(terminal(page).getByText("hello@digitalseraph.com").first()).toBeVisible();
    await expect(terminal(page).getByText(/tip: type 'help'/)).toHaveCount(0);
  });
});

test("résumé terminal keeps its two-column grid at 1440", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/resume");
  const display = await page.locator("main > div > .grid").evaluate((el) => getComputedStyle(el).display);
  expect(display).toBe("grid");
});

test("résumé page has no sideways scroll at 390", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/resume");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("cat projects/<slug>.md does not download the SQLite engine", async ({ page }) => {
  const wasm: string[] = [];
  page.on("request", (r) => { if (/sqlite|\.wasm|sql_dump/.test(r.url())) wasm.push(r.url()); });
  await page.goto("/resume");
  // Wait for the intro to finish; typing during it races the auto-typed command.
  await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
  await page.locator("input").fill("cat projects/01-jump.md");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: /read case study/ })).toBeVisible();
  expect(wasm).toEqual([]);
});

test.describe("résumé as a document", () => {
  test("reads as a document, and goes back to the same terminal", async ({ page }) => {
    await page.goto("/resume");
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await page.getByRole("button", { name: "Read as a document" }).click();
    await expect(terminal(page)).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: "David Miller" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Work Experience" })).toBeVisible();
    // Each job is a heading, to jump between them, and the addresses are links.
    await expect(page.locator(".print-view .experience").getByRole("heading", { level: 3 })).not.toHaveCount(0);
    await expect(page.locator(".print-view").getByRole("link", { name: "hello@digitalseraph.com" })).toHaveAttribute("href", "mailto:hello@digitalseraph.com");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

    await page.getByRole("button", { name: "Back to the terminal" }).click();
    await expect(terminal(page).getByText("David Miller", { exact: false })).toBeVisible();
    await expect(page.locator(".print-view")).toBeHidden();
  });

  test("saves as PDF through the browser's print window", async ({ page }) => {
    await page.addInitScript(() => { window.print = () => { document.title = "printed"; }; });
    await page.goto("/resume");
    await page.getByRole("button", { name: "Save as PDF" }).click();
    await expect(page).toHaveTitle("printed");
  });

  test("the prompt stays on the screen", async ({ page }) => {
    for (const size of [{ width: 1280, height: 720 }, { width: 390, height: 780 }]) {
      await page.setViewportSize(size);
      await page.goto("/resume");
      await expect(page.getByRole("textbox", { name: /resume terminal prompt/i })).toBeInViewport({ ratio: 1 });
    }
  });
});
