import { expect, openEditor, publishButton, saveState, test } from "./items";

// What the real handlers refuse, as the editor shows it. The unit tests answer the page themselves.

const VALID = { title: "Refused", date: "2099-01-01", tags: [], excerpt: "An e2e post." };

test("a draft that another tab changed is neither published nor discarded", async ({ context, items, page }) => {
  const slug = "2099-06-01-e2e-refused";
  const path = `writing/${slug}`;
  await items.createValidPost(slug, "Refused");
  await items.publish(path);
  await items.saveDraft(path, VALID, "Mine.");
  const other = await context.newPage();
  await openEditor(page, path);
  await openEditor(other, path);
  await items.saveDraft(path, { ...VALID, title: "Elsewhere" }, "Theirs.");

  await publishButton(page).click();
  await expect(saveState(page)).toHaveText("Changed elsewhere - reload");
  await other.getByRole("button", { name: "Discard draft" }).click();
  await other.getByRole("dialog").getByRole("button", { name: "Discard draft" }).click();
  await expect(saveState(other)).toHaveText("Changed elsewhere - reload");
  expect(await items.get(path)).toMatchObject({ hasDraft: true, data: { title: "Elsewhere" } });
});

test("a draft that was published elsewhere has nothing left to publish", async ({ items, page }) => {
  const slug = "2099-06-02-e2e-published";
  await items.createValidPost(slug, "Refused");
  await openEditor(page, `writing/${slug}`);
  await items.publish(`writing/${slug}`);
  await publishButton(page).click();
  await expect(page.getByRole("alert")).toContainText("There is nothing to publish");
});

test("an item that was deleted elsewhere keeps the text on the page, and Delete counts it as deleted", async ({ items, page }) => {
  const slug = "2099-06-03-e2e-gone";
  await items.createValidPost(slug, "Refused");
  await openEditor(page, `writing/${slug}`);
  await items.remove(`writing/${slug}`);
  await page.getByLabel("Title").fill("Only here");
  await expect(page.getByRole("alert")).toHaveText("This item was deleted elsewhere. Copy your text before you leave.");
  await expect(page.getByLabel("Title")).toHaveValue("Only here");

  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(slug);
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Content" })).toBeVisible();
});

test("a text that cannot be rendered is said in the preview and at the text", async ({ items, page }) => {
  const slug = "2099-06-04-e2e-too-deep";
  await items.createValidPost(slug, "Refused", `${">".repeat(101)} too deep`);
  await openEditor(page, `writing/${slug}`);
  await expect(page.getByRole("region", { name: "Preview" }).locator(".admin-preview__problem")).not.toBeEmpty();
  await publishButton(page).click();
  await expect(page.getByText("Not published: some parts need a correction.")).toBeVisible();
  await expect(page.locator(".admin-split .admin-errors")).not.toBeEmpty();
});
