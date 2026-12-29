// @vitest-environment nuxt
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createError } from "h3";
import { Window } from "happy-dom";
import { flushPromises } from "@vue/test-utils";
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { defineComponent, h, onMounted, type Component } from "vue";
import type { PreviewMessage } from "#shared/types/admin";
import PreviewPage from "~/pages/admin/preview.vue";
import { useThemeStore } from "~/stores/theme";
import { THEME_PENDING_CLASS } from "~/themes/headScript";
import type { ThemeId } from "~/themes/ids";
import { __setThemeViewsForTest } from "~/themes/registry";

const root = document.documentElement;
let reads: string[] = [];
let contentFails = false;
for (const name of ["refs", "resume", "site"]) {
  registerEndpoint(`/api/content/${name}`, () => {
    reads.push(name);
    if (contentFails) throw createError({ statusCode: 500 });
    return name === "refs" ? { projects: [], posts: [] } : { theme: "default", board: null };
  });
}

/** Every mount of a layout or a view, in order. */
let mounts: string[] = [];
const stub = (label: string): Component =>
  defineComponent({
    props: { post: { type: Object, default: null } },
    setup(props, { slots }) {
      if (props.post?.title === "no start") throw new Error("broken setup");
      onMounted(() => mounts.push(label));
      return () => {
        if (props.post?.title === "boom") throw new Error("broken view");
        return h("div", { class: "stub" }, [label, props.post?.title, slots.default?.()]);
      };
    },
  });
const themeViews = (id: ThemeId, wait: Promise<unknown> = Promise.resolve()) => {
  const load = (component: Component) => () => wait.then(() => ({ default: component }));
  return { layout: load(stub(`${id}-layout`)), post: load(stub(`${id}-post`)) };
};
function register(waits: Partial<Record<ThemeId, Promise<unknown>>> = {}) {
  __setThemeViewsForTest({
    default: themeViews("default", waits.default),
    "living-type": themeViews("living-type", waits["living-type"]),
    "departures-board": themeViews("departures-board", waits["departures-board"]),
  });
}

let wrapper: Awaited<ReturnType<typeof mountSuspended>>;
let answers: ReturnType<typeof vi.spyOn<Window & typeof globalThis, "postMessage">>;
const answered = () => answers.mock.calls.map(([message]) => message);

type Preview = Extract<PreviewMessage, { type: "preview" }>;
/** The page is not framed here, so its parent is the window itself. */
async function send(message: Partial<Preview> & { title?: string }, from: Partial<MessageEventInit> = {}) {
  const { title = "Hi", ...rest } = message;
  const data: Preview = { type: "preview", view: "post", theme: "default", mode: "dark", props: { post: { title } }, ...rest };
  window.dispatchEvent(new MessageEvent("message", { data, origin: window.location.origin, source: window, ...from }));
  await flushPromises();
}

beforeEach(async () => {
  // Node's own localStorage shadows happy-dom's (see tests/unit/theme.test.ts).
  vi.stubGlobal("localStorage", new Window().localStorage);
  answers = vi.spyOn(window, "postMessage").mockImplementation(() => {});
  clearNuxtData();
  reads = [];
  mounts = [];
  contentFails = false;
  register();
});
afterEach(() => {
  wrapper.unmount();
  __setThemeViewsForTest(null);
  useThemeStore().$reset();
  root.removeAttribute("data-theme");
  root.removeAttribute("data-theme-name");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const open = async () => {
  wrapper = await mountSuspended(PreviewPage);
  await flushPromises();
};

describe("starting", () => {
  it("shows the page, which waits for a theme that never comes here, and tells its own origin that it is ready", async () => {
    root.classList.add(THEME_PENDING_CLASS);
    await open();
    expect(root.classList.contains(THEME_PENDING_CLASS)).toBe(false);
    expect(answers.mock.calls).toEqual([[{ type: "ready" }, window.location.origin]]);
    expect(wrapper.find(".stub").exists()).toBe(false);
  });

  it("holds the public data, so a theme switch reads nothing again", async () => {
    await open();
    await send({});
    await send({ theme: "living-type" });
    expect(reads.sort()).toEqual(["refs", "resume", "site"]);
  });

  it("still shows the preview when that data does not load", async () => {
    contentFails = true;
    await open();
    await send({});
    expect(wrapper.text()).toBe("default-layoutdefault-postHi");
  });
});

describe("a preview message", () => {
  it("renders the view in the theme and mode it names, and says so", async () => {
    await open();
    await send({ theme: "living-type", mode: "light" });
    expect(wrapper.text()).toBe("living-type-layoutliving-type-postHi");
    expect(root.getAttribute("data-theme-name")).toBe("living-type");
    expect(root.getAttribute("data-theme")).toBe("light");
    expect(answers.mock.calls.at(-1)).toEqual([{ type: "shown" }, window.location.origin]);
    await send({ theme: "living-type", mode: "dark" });
    expect(root.hasAttribute("data-theme")).toBe(false);
  });

  it("writes nothing to the visitor's stored theme", async () => {
    localStorage.setItem("ds-theme-name", "departures-board");
    await open();
    await send({ theme: "living-type", mode: "light" });
    expect(localStorage.getItem("ds-theme-name")).toBe("departures-board");
    expect(localStorage.getItem("ds-theme")).toBeNull();
  });

  it.each([
    ["another origin", { origin: "https://evil.example" }],
    ["another window", { source: { postMessage: () => {} } as never }],
    ["no window", { source: null }],
  ])("is ignored from %s", async (_name, from) => {
    await open();
    await send({ title: "Good" });
    await send({ title: "Forged", theme: "living-type" }, from);
    expect(wrapper.text()).toBe("default-layoutdefault-postGood");
  });

  it.each([
    ["nothing", null],
    ["a text", "preview"],
    ["an unknown theme", { theme: "constructor" }],
    ["an unknown view", { view: "constructor" }],
    ["a view that is not for a preview", { view: "home" }],
    ["an unknown mode", { mode: "sepia" }],
    ["no content", { props: null }],
  ])("is ignored when it holds %s", async (_name, wrong) => {
    // An error in a listener reaches the window only.
    const errors = vi.fn();
    window.addEventListener("error", errors);
    await open();
    await send({ title: "Good" });
    const rest = typeof wrong === "object" && wrong ? { type: "preview", view: "post", theme: "default", mode: "dark", props: {}, ...wrong } : wrong;
    await send({}, { data: rest });
    window.removeEventListener("error", errors);
    expect(wrapper.text()).toBe("default-layoutdefault-postGood");
    expect(answered()).toEqual([{ type: "ready" }, { type: "shown" }]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("hands Ctrl+S to the editor, so the browser does not save this page", async () => {
    await open();
    await send({});
    const key = new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(true);
    expect(answered().at(-1)).toEqual({ type: "save" });
  });

  it("changes only the props for new content", async () => {
    await open();
    await send({});
    const activate = vi.spyOn(useThemeStore(), "activate");
    await send({ title: "Changed" });
    await send({ title: "Changed again", mode: "light" });
    expect(wrapper.text()).toContain("Changed again");
    expect(mounts.toSorted()).toEqual(["default-layout", "default-post"]);
    // It would put the page back to an old scroll position.
    expect(activate).not.toHaveBeenCalled();
  });

  it("is something to look at: no click, and no file dropped on it, does anything", async () => {
    await open();
    await send({});
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    const dataTransfer = { types: ["Files"], dropEffect: "copy" };
    const drop = Object.assign(new Event("drop", { bubbles: true, cancelable: true }), { dataTransfer });
    for (const event of [click, drop]) {
      document.body.dispatchEvent(event);
      expect(event.defaultPrevented, event.type).toBe(true);
    }
  });

  it("listens no longer once the page is gone", async () => {
    await open();
    wrapper.unmount();
    await send({});
    expect(answered()).toEqual([{ type: "ready" }]);
  });
});

describe("the newest message wins", () => {
  it("over one whose theme loads later", async () => {
    let finish!: () => void;
    register({ "living-type": new Promise<void>((resolve) => (finish = resolve)) });
    await open();
    await send({ theme: "living-type", title: "Old" });
    await send({ theme: "departures-board", title: "New" });
    finish();
    await flushPromises();
    expect(wrapper.text()).toBe("departures-board-layoutdepartures-board-postNew");
    expect(root.getAttribute("data-theme-name")).toBe("departures-board");
    expect(answered()).toEqual([{ type: "ready" }, { type: "shown" }]);
  });

  it("over one whose theme fails later", async () => {
    let fail!: (error: Error) => void;
    register({ "living-type": new Promise((_, reject) => (fail = reject)) });
    await open();
    await send({ theme: "living-type" });
    await send({ theme: "departures-board" });
    fail(new Error("offline"));
    await flushPromises();
    expect(answered()).toEqual([{ type: "ready" }, { type: "shown" }]);
  });
});

describe("failures", () => {
  it("keeps the last preview when a theme does not load, and says so", async () => {
    const offline = Promise.reject(new Error("offline"));
    offline.catch(() => {});
    register({ "living-type": offline });
    await open();
    await send({ title: "Good" });
    await send({ title: "Newer", theme: "living-type", mode: "light" });
    expect(wrapper.text()).toBe("default-layoutdefault-postGood");
    expect(root.getAttribute("data-theme-name")).toBe("default");
    expect(root.hasAttribute("data-theme")).toBe(false);
    expect(answered().slice(1)).toEqual([{ type: "shown" }, { type: "failed", reason: "theme", theme: "living-type" }]);
  });

  it.each([
    ["at first", "boom", []],
    ["after a good one", "boom", ["Good"]],
    ["before it is there", "no start", []],
  ])("reports a view that breaks %s, and starts fresh with the next message", async (_name, broken, before) => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await open();
    for (const title of before) await send({ title });
    await send({ title: broken });
    expect(answered().at(-1)).toEqual({ type: "failed", reason: "view", theme: "default" });
    expect(logged).toHaveBeenCalled();
    await send({ title: "Fixed" });
    expect(wrapper.text()).toBe("default-layoutdefault-postFixed");
    expect(answered().at(-1)).toEqual({ type: "shown" });
  });
});
