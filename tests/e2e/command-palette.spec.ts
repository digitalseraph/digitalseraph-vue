import { test, expect } from "./themeReady";

test.describe("command palette", () => {
  test("opens with Ctrl+K (Cmd+K on Mac) and closes with Escape", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    const accel = process.platform === "darwin" ? "Meta" : "Control";
    await page.keyboard.press(`${accel}+K`);
    const palette = page.getByRole("dialog", { name: /command palette/i });
    await expect(palette).toBeVisible();
    await expect(palette.getByRole("combobox")).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: /command palette/i })).toHaveCount(0);
  });

  test("arrow keys change selection, Enter navigates", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    const accel = process.platform === "darwin" ? "Meta" : "Control";
    await page.keyboard.press(`${accel}+K`);
    const palette = page.getByRole("dialog", { name: /command palette/i });
    await expect(palette).toBeVisible();

    // First option is "home" (the "/" route) by default order. ArrowDown moves to "about".
    await page.keyboard.press("ArrowDown");
    // Enter navigates to the selected option
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/about$/);
  });

  test("typing a project title filters to that project", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    const accel = process.platform === "darwin" ? "Meta" : "Control";
    await page.keyboard.press(`${accel}+K`);
    const palette = page.getByRole("dialog", { name: /command palette/i });
    await expect(palette).toBeVisible();
    await palette.getByRole("combobox").fill("jump");
    // Jump project should be a filtered result
    await expect(palette.getByText("Jump")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/work\/01-jump$/);
  });

  test("empty query shows all entries including projects", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html[data-hydrated]")).toBeAttached();
    const accel = process.platform === "darwin" ? "Meta" : "Control";
    await page.keyboard.press(`${accel}+K`);
    const palette = page.getByRole("dialog", { name: /command palette/i });
    // Scroll the listbox; expect both a page and a project to be present
    await expect(palette.getByRole("option", { name: /about/i })).toBeVisible();
    await expect(palette.getByRole("option", { name: /jump/i })).toBeVisible();
  });

  test("tells a screen reader which entry is selected, and how many there are", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("ControlOrMeta+K");
    const palette = page.getByRole("dialog", { name: /command palette/i });
    const input = palette.getByRole("combobox");
    await expect(input).toHaveAttribute("aria-expanded", "true");
    const active = async () => palette.locator(`[id="${await input.getAttribute("aria-activedescendant")}"]`);
    await expect(await active()).toHaveText(/home/);
    await expect(await active()).toHaveAttribute("aria-selected", "true");
    await input.press("ArrowDown");
    await expect(await active()).toHaveText(/about/);
    // Not by colour alone.
    await expect((await active()).getByText("❯")).toBeVisible();

    await input.press("End"); // the text cursor's key, not the list's
    await input.press("ArrowUp");
    await input.press("ArrowUp"); // round to the last entry, which is out of view until then
    await expect(await active()).toBeInViewport({ ratio: 1 });

    await input.fill("jump");
    await expect(palette.getByRole("status")).toHaveText("1 result");
    await input.fill("no such thing");
    await expect(palette.getByRole("status")).toHaveText("0 results");
    await expect(input).not.toHaveAttribute("aria-activedescendant", /./);
  });

  test("keeps the focus inside, and gives it back", async ({ page }) => {
    await page.goto("/");
    const opener = page.getByRole("button", { name: /open command palette/i });
    await opener.click();
    const input = page.getByRole("dialog", { name: /command palette/i }).getByRole("combobox");
    await expect(input).toBeFocused();
    for (const key of ["Tab", "Tab", "Shift+Tab"]) {
      await page.keyboard.press(key);
      await expect(input).toBeFocused();
    }
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
  });

  test("the arrow keys pass the fold with the mouse resting on the list", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 420 });
    await page.goto("/");
    await page.mouse.move(640, 250);
    await page.keyboard.press("ControlOrMeta+K");
    const palette = page.getByRole("dialog", { name: /command palette/i });
    const input = palette.getByRole("combobox");
    await expect(input).toBeFocused();
    const count = await palette.getByRole("option").count();
    for (let i = 1; i < count; i++) {
      await input.press("ArrowDown");
      await expect(palette.getByRole("option").nth(i)).toHaveAttribute("aria-selected", "true");
      await expect(palette.getByRole("option").nth(i)).toBeInViewport({ ratio: 1 });
    }
    // A mouse that moves still selects.
    const row = (await palette.getByRole("option").nth(count - 2).boundingBox())!;
    await page.mouse.move(row.x + 60, row.y + row.height / 2, { steps: 3 });
    await expect(palette.getByRole("option").nth(count - 2)).toHaveAttribute("aria-selected", "true");
  });

  test("a click beside the entries keeps the keyboard working", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("ControlOrMeta+K");
    const palette = page.getByRole("dialog", { name: /command palette/i });
    await palette.getByText("navigate").click();
    await expect(palette.getByRole("combobox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(palette).toHaveCount(0);
  });

  test("closing it does not move the page", async ({ page }) => {
    await page.goto("/");
    // Focused far down the page, then left behind by scrolling.
    await page.getByRole("button", { name: "Pause the moving skills" }).focus();
    await page.evaluate(() => window.scrollTo(0, 300));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(300);
    await page.keyboard.press("ControlOrMeta+K");
    await expect(page.getByRole("dialog", { name: /command palette/i })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: /command palette/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Pause the moving skills" })).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(300);
  });

  test("typing starts again at the best match", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("ControlOrMeta+K");
    const palette = page.getByRole("dialog", { name: /command palette/i });
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown");
    await palette.getByRole("combobox").fill("e");
    await expect(palette.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  });
});
