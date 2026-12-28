import { test, expect } from "@playwright/test";

// Worker project only: the built Worker under `wrangler dev`, assets included.
test("/ is served", async ({ request }) => {
  const res = await request.get("/");
  expect(res.status()).toBe(200);
});

test("client navigation from /work opens a project", async ({ page }) => {
  await page.goto("/work");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await page.locator('a[href="/work/01-jump"]').first().click();
  await expect(page).toHaveURL(/\/work\/01-jump$/);
  await expect(page.getByRole("heading", { level: 1, name: "Jump" })).toBeVisible();
});

test("an unknown path shows the 404 page", async ({ page }) => {
  const res = await page.goto("/nope");
  expect(res?.status()).toBe(404);
  await expect(page.getByText("No such file or directory")).toBeVisible();
});
