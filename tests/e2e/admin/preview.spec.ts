import { test, expect, type Frame, type Page } from "@playwright/test";
import type { PreviewMessage } from "../../../shared/types/admin";
import { THEME_IDS } from "../../../shared/themeIds";
import { signIn } from "./session";

// The framed page on its own: each test frames it itself, as the editor's preview pane does.

type Preview = Extract<PreviewMessage, { type: "preview" }>;
type TopWindow = Window & { answers: PreviewMessage[] };

/** David's own choice on the public site, which no preview may change. */
const STORED = { "ds-theme-name": "living-type", "ds-theme": "light" };

test.use({
  storageState: async ({ baseURL }, use) => {
    const localStorage = Object.entries(STORED).map(([name, value]) => ({ name, value }));
    await use({ cookies: [], origins: [{ origin: baseURL!, localStorage }] });
  },
});

test.beforeEach(async ({ baseURL, context }) => {
  const isElsewhere = (url: URL) => url.protocol.startsWith("http") && url.hostname !== "localhost";
  await context.route(isElsewhere, (route) => route.abort());
  // Sign-in answers with a redirect to GitHub, and a route does not see the hops of a redirect.
  await context.route("**/admin/auth/login*", (route) => route.fulfill({ contentType: "text/html", body: "Sign-in" }));
  await signIn(context, baseURL!);
});

const paragraphs = Array.from({ length: 60 }, (_, i) => ["p", {}, `Paragraph ${i + 1}.`]);
const bodyOf = (heading: string) => ({
  type: "minimark",
  value: [
    ["h2", { id: "part" }, ["a", { href: "#part" }, heading]],
    ["p", {}, ["a", { href: "/work" }, "Inside"], " ", ["a", { href: "https://example.com", target: "_blank" }, "Outside"]],
    ...paragraphs,
  ],
});
/** `02-thrivee` has a project on both sides, so the links and keys to them are there. */
const workMessage = (heading: string, rest: Partial<Preview> = {}): Preview => ({
  type: "preview",
  view: "workDetail",
  theme: "default",
  mode: "dark",
  props: {
    project: {
      title: "A draft", year: 2026, role: "Lead", stack: ["Vue"], featured: false, summary: "A draft.",
      links: { live: "https://example.com", writeup: "/writing" },
      id: "work/02-thrivee", stem: "work/02-thrivee", body: bodyOf(heading),
    },
  },
  ...rest,
});

const answersOf = (page: Page) => page.evaluate(() => (window as unknown as TopWindow).answers);
const post = (page: Page, message: Preview) =>
  page.evaluate((data) => {
    document.querySelector<HTMLIFrameElement>("#preview")!.contentWindow!.postMessage(data, location.origin);
  }, message);

/** Sends a preview and waits for the page's answer, which comes just before the content is there. */
async function show(page: Page, message: Preview) {
  const before = (await answersOf(page)).length;
  await post(page, message);
  await expect.poll(async () => (await answersOf(page)).slice(before)).toEqual([{ type: "shown" }]);
}

/** Frames the preview on a signed-in admin page, over the whole window. */
async function openPreview(page: Page): Promise<Frame> {
  await page.goto("/admin");
  await expect(page.locator("html[data-hydrated]")).toBeAttached();
  await page.evaluate(() => {
    const top = window as unknown as TopWindow;
    top.answers = [];
    window.addEventListener("message", (event) => top.answers.push(event.data));
    const frame = Object.assign(document.createElement("iframe"), { id: "preview", src: "/admin/preview" });
    frame.style.cssText = "position: fixed; inset: 0; z-index: 99; width: 100%; height: 100%";
    document.body.append(frame);
  });
  await expect.poll(() => answersOf(page)).toEqual([{ type: "ready" }]);
  return page.frames().find((frame) => frame.parentFrame() === page.mainFrame())!;
}

const heading = (frame: Frame) => frame.locator("h2#part");
const storedIn = (page: Page) => page.evaluate(() => ({ ...localStorage }));
/** Where the page has come to rest: a scroll by key or touch goes on for a while and swallows the next one. */
const restingScrollY = (frame: Frame) =>
  frame.evaluate(async () => {
    let still = 0;
    for (let y = window.scrollY; still < 5; y = window.scrollY) {
      await new Promise(requestAnimationFrame);
      still = window.scrollY === y ? still + 1 : 0;
    }
    return window.scrollY;
  });
async function scrollTo(frame: Frame, top: number) {
  await restingScrollY(frame);
  await frame.evaluate((y) => window.scrollTo(0, y), top);
  expect(await restingScrollY(frame)).toBe(top);
}

/** Counts the messages that reach the page, so a test knows when an ignored one has arrived. */
async function countMessages(frame: Frame): Promise<() => Promise<number>> {
  await frame.evaluate(() => {
    const counted = window as unknown as { received: number };
    counted.received = 0;
    window.addEventListener("message", () => (counted.received += 1));
  });
  return () => frame.evaluate(() => (window as unknown as { received: number }).received);
}

test("switching the preview to departures-board renders that theme, and leaves the stored theme alone", async ({ page }) => {
  const frame = await openPreview(page);
  await show(page, workMessage("First"));
  await expect(frame.locator("html")).toHaveAttribute("data-theme-name", "default");
  await show(page, workMessage("Second", { theme: "departures-board" }));
  await expect(frame.locator("html")).toHaveAttribute("data-theme-name", "departures-board");
  await expect(frame.locator(".db-shell")).toHaveCount(1);
  await expect(heading(frame)).toHaveText("Second");
  // The stored mode is light: the message decides, not the head script.
  await expect(frame.locator("html")).not.toHaveAttribute("data-theme");
  await show(page, workMessage("Second", { theme: "departures-board", mode: "light" }));
  await expect(frame.locator("html")).toHaveAttribute("data-theme", "light");
  expect(await storedIn(page)).toEqual(STORED);
});

test("after quick switches the last theme is shown", async ({ page }) => {
  const frame = await openPreview(page);
  for (const theme of [...THEME_IDS, ...THEME_IDS, "living-type"] as const) await post(page, workMessage(theme, { theme }));
  await expect.poll(async () => (await answersOf(page)).at(-1)).toEqual({ type: "shown" });
  await expect(heading(frame)).toHaveText("living-type");
  await expect(frame.locator("html")).toHaveAttribute("data-theme-name", "living-type");
  await expect(frame.locator(".lt-shell")).toHaveCount(1);
});

test("new text keeps the page: same elements, same place", async ({ page }) => {
  const frame = await openPreview(page);
  await show(page, workMessage("First"));
  await expect(heading(frame)).toHaveText("First");
  await frame.evaluate(() => document.querySelector("main h1")!.setAttribute("data-kept", ""));
  await scrollTo(frame, 600);
  await show(page, workMessage("Second"));
  await expect(heading(frame)).toHaveText("Second");
  await expect(frame.locator("main h1[data-kept]")).toHaveCount(1);
  expect(await restingScrollY(frame)).toBe(600);
});

test("every view shows in every theme when the public data does not load", async ({ context, page }) => {
  await context.route("**/api/content/**", (route) => route.abort());
  const frame = await openPreview(page);
  const item = { title: "A draft", body: bodyOf("Body") };
  const views: Pick<Preview, "view" | "props">[] = [
    { view: "workDetail", props: workMessage("Body").props },
    { view: "post", props: { post: { ...item, date: "2026-01-02", tags: [], excerpt: "x", id: "writing/x", stem: "writing/x" } } },
    { view: "about", props: { about: { ...item, summary: "x" } } },
  ];
  for (const theme of THEME_IDS) {
    for (const view of views) {
      await show(page, workMessage("", { ...view, theme }));
      await expect(heading(frame), `${view.view} in ${theme}`).toHaveText("Body");
    }
  }
});

test.describe("read only", () => {
  test.use({ hasTouch: true });

  /** Uses every control in every way a visitor can: mouse, middle button, Ctrl and the keyboard. */
  async function useEveryControl(page: Page, frame: Frame) {
    const controls = await frame.locator("a:visible, button:visible, input:visible").all();
    expect(controls.length).toBeGreaterThan(5);
    for (const control of controls) {
      // The header hides after scrolling down, and a skip link is off the page until it has the focus.
      await scrollTo(frame, 0);
      await control.focus();
      await control.click({ force: true, noWaitAfter: true });
      await control.click({ force: true, noWaitAfter: true, button: "middle" });
      await control.click({ force: true, noWaitAfter: true, modifiers: ["Control"] });
      await control.focus();
      for (const key of ["Enter", " ", "ArrowDown", "Control+Enter"]) await page.keyboard.press(key);
    }
    for (const key of ["Control+k", "Meta+k", "j", "k", "ArrowRight", "ArrowLeft"]) await page.keyboard.press(key);
  }

  for (const theme of THEME_IDS) {
    for (const width of [1280, 390]) {
      test(`no control of ${theme} does anything at ${width}px`, async ({ context, page }) => {
        const opened: string[] = [];
        await page.setViewportSize({ width, height: 800 });
        const frame = await openPreview(page);
        context.on("page", (popup) => opened.push(popup.url()));
        await show(page, workMessage("First", { theme }));
        await expect(heading(frame)).toHaveText("First");
        await expect(frame.locator('a[href="/work/01-jump"], a[href="/work/03-gofan"]').first()).toBeVisible();
        // No theme has a form on these pages today.
        await frame.evaluate(() => {
          const form = Object.assign(document.createElement("form"), { action: "/work" });
          form.innerHTML = '<input name="q" aria-label="Search"><button>Send</button>';
          document.querySelector("main")!.prepend(form);
        });

        await useEveryControl(page, frame);

        // Still the same page, which goes on listening.
        await show(page, workMessage("Second", { theme }));
        await expect(heading(frame)).toHaveText("Second");
        expect(new URL(frame.url()).pathname + new URL(frame.url()).hash).toBe("/admin/preview");
        await expect(frame.locator("html")).toHaveAttribute("data-theme-name", theme);
        await expect(frame.locator("html")).not.toHaveAttribute("data-theme");
        await expect(frame.locator('[role="dialog"]:visible, [role="menu"]:visible')).toHaveCount(0);
        expect(new URL(page.url()).pathname).toBe("/admin");
        expect(opened).toEqual([]);
        expect(await storedIn(page)).toEqual(STORED);
      });
    }
  }

  test("the wheel, touch and the keyboard still scroll, and Tab still reaches the links", async ({ context, page }) => {
    const frame = await openPreview(page);
    await show(page, workMessage("First"));
    await expect(heading(frame)).toHaveText("First");
    const expectScroll = async (act: () => Promise<unknown>, from = 0) => {
      await scrollTo(frame, from);
      await act();
      await expect.poll(async () => Math.abs((await restingScrollY(frame)) - from)).toBeGreaterThan(20);
    };
    await page.mouse.move(640, 400);
    await expectScroll(() => page.mouse.wheel(0, 300));
    const cdp = await context.newCDPSession(page);
    await expectScroll(async () => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 640, y: 500 }] });
      for (const y of [460, 420, 380, 340, 300]) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 640, y }] });
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    });
    await page.mouse.click(640, 400);
    for (const key of ["PageDown", " ", "ArrowDown", "End"]) await expectScroll(() => page.keyboard.press(key));
    for (const key of ["PageUp", "ArrowUp", "Home"]) await expectScroll(() => page.keyboard.press(key), 900);

    await page.keyboard.press("Tab");
    expect(await frame.evaluate(() => document.activeElement?.matches("a, button"))).toBe(true);
  });
});

// Each sender fails one check only, so each check has a test of its own.
test.describe("a message from elsewhere is ignored", () => {
  const forged = workMessage("Forged");

  for (const [name, src, origin] of [
    ["another window of this origin", "about:blank", "own"],
    ["a data: page", "data:text/html,<p>Other</p>", "null"],
  ] as const) {
    test(`from ${name}`, async ({ baseURL, page }) => {
      const frame = await openPreview(page);
      await show(page, workMessage("Genuine"));
      await expect(heading(frame)).toHaveText("Genuine");
      const received = await countMessages(frame);
      await page.evaluate(
        (url) =>
          new Promise((resolve) => {
            const other = Object.assign(document.createElement("iframe"), { src: url, onload: resolve });
            document.body.append(other);
          }),
        src,
      );
      const other = page.frames().find((f) => f.parentFrame() === page.mainFrame() && f !== frame)!;
      expect(await other.evaluate(() => window.origin)).toBe(origin === "own" ? baseURL : origin);

      await other.evaluate((data) => window.parent.frames[0]!.postMessage(data, "*"), forged);
      await expect.poll(received).toBe(1);
      // An accepted message would be on the page long before this one is answered.
      await page.waitForTimeout(500);
      await expect(heading(frame)).toHaveText("Genuine");
      expect(await answersOf(page)).toEqual([{ type: "ready" }, { type: "shown" }]);
    });
  }

  // Another port of localhost is another origin of the same site, so the session cookie is still sent.
  test("from a parent page of another origin", async ({ baseURL, context, page }) => {
    const elsewhere = `http://localhost:${Number(new URL(baseURL!).port) - 2}/elsewhere`;
    await context.route(elsewhere, (route) =>
      route.fulfill({ contentType: "text/html", body: `<iframe id="preview" src="${baseURL}/admin/preview"></iframe>` }),
    );
    // The browser refuses this frame because of its headers; without them only the page's own check is left.
    await context.route(`${baseURL}/admin/preview`, async (route) => {
      const response = await route.fetch();
      const { "x-frame-options": framing, ...headers } = response.headers();
      expect(framing).toBe("SAMEORIGIN");
      await route.fulfill({ response, headers });
    });
    await page.goto(elsewhere);
    await expect(page.frameLocator("#preview").locator("html[data-hydrated]")).toBeAttached();
    const frame = page.frames().find((f) => f.parentFrame() === page.mainFrame())!;
    const received = await countMessages(frame);
    await page.evaluate((data) => window.frames[0]!.postMessage(data, "*"), forged);
    await expect.poll(received).toBe(1);
    await page.waitForTimeout(1500);
    await expect(frame.locator("main")).toHaveCount(0);
  });
});

test.describe("in the editor", () => {
  const slug = "2099-03-01-e2e-preview";
  let headers: Record<string, string>;
  const remove = (page: Page) => page.request.delete(`/api/admin/items/writing/${slug}`, { headers });
  const pane = (page: Page) => page.getByRole("region", { name: "Preview" });

  /** Opens a new post with valid fields, and gives its preview. */
  async function openEditor(page: Page) {
    await remove(page);
    const created = await page.request.post(`/api/admin/items/writing/${slug}`, { headers, data: { title: "Preview" } });
    expect(created.ok()).toBe(true);
    await page.goto(`/admin/writing/${slug}`);
    await page.getByLabel("Excerpt").fill("An e2e post.");
    return page.frameLocator('iframe[title="Preview"]');
  }

  test.beforeEach(async ({ baseURL, context }) => {
    headers = { "x-csrf-token": (await signIn(context, baseURL!)).csrf, origin: baseURL! };
  });
  test.afterEach(async ({ page }) => {
    await remove(page);
  });

  test("typing a heading shows it in the preview", async ({ page }) => {
    const preview = await openEditor(page);
    await page.locator(".cm-content").fill("## Preview check");
    await expect(preview.locator("main h2").first()).toHaveText("Preview check", { timeout: 2000 });
  });

  test("the pane's theme and mode change the preview only", async ({ page }) => {
    const preview = await openEditor(page);
    await pane(page).getByLabel("Theme").selectOption("departures-board");
    await expect(preview.locator('html[data-theme-name="departures-board"]')).toBeAttached();
    await pane(page).getByLabel("Light").check();
    await expect(preview.locator('html[data-theme="light"]')).toBeAttached();
    expect(await storedIn(page)).toEqual(STORED);
  });

  test("a theme whose files do not load is named, and the last preview stays", async ({ context, page }) => {
    const preview = await openEditor(page);
    await pane(page).getByLabel("Theme").selectOption("default");
    await expect(preview.locator('html[data-theme-name="default"]')).toBeAttached();
    await expect(preview.locator("main h1")).toHaveText("Preview");

    await context.route("**/_nuxt/**", (route) => route.abort());
    await pane(page).getByLabel("Theme").selectOption("living-type");
    await expect(pane(page).getByRole("status")).toHaveText(
      "The Living type theme did not load, so the preview has not changed. Choose another theme, or reload the page.",
    );
    await expect(preview.locator('html[data-theme-name="default"] main h1')).toHaveText("Preview");
  });

  test("a theme that hangs is said to be still loading", async ({ context, page }) => {
    const preview = await openEditor(page);
    await pane(page).getByLabel("Theme").selectOption("default");
    await expect(preview.locator("main h1")).toHaveText("Preview");
    await context.route("**/_nuxt/**", () => {});
    await pane(page).getByLabel("Theme").selectOption("living-type");
    await expect(pane(page).getByRole("status")).toContainText("The preview is still loading.", { timeout: 7000 });
  });

  test("Ctrl+S in the preview saves the post", async ({ page }) => {
    const preview = await openEditor(page);
    await expect(preview.locator("main h1")).toBeVisible();
    await preview.locator("main").click();
    // Slower than the test, so only the key can have saved it.
    await page.clock.install();
    await page.getByLabel("Excerpt").fill("Changed.");
    await preview.locator("main").click();
    await page.keyboard.press("ControlOrMeta+s");
    const state = page.getByRole("banner").getByRole("status");
    await expect(state).toHaveText("Saved");
  });
});
