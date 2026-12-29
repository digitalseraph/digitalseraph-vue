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
});
