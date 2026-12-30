// @vitest-environment nuxt
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, reactive } from "vue";
import { flushPromises } from "@vue/test-utils";
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import type { PreviewMessage } from "#shared/types/admin";
import type { MinimarkBody } from "#shared/types/content";
import PreviewPane from "~/components/admin/PreviewPane.vue";

registerEndpoint("/api/content/site", () => ({ theme: "living-type", board: null }));

const bodyOf = (text: string): MinimarkBody => ({ type: "minimark", value: [["p", {}, text]] });
const DATA = { title: "A post", date: "2026-01-02", tags: ["a"], excerpt: "About it." };
const REQUIRED = "The preview appears once the required fields are filled.";

/** The framed page. It takes only what a real window takes: `structuredClone` refuses a Vue proxy as `postMessage` does. */
const frameWindow = {
  postMessage: vi.fn((message: PreviewMessage, _targetOrigin: string) => void structuredClone(message)),
};
const sent = () => frameWindow.postMessage.mock.calls.map(([message]) => message);
const lastSent = () => sent().at(-1) as Extract<PreviewMessage, { type: "preview" }>;

let wrapper: Awaited<ReturnType<typeof mountSuspended<typeof PreviewPane>>>;
type Props = InstanceType<typeof PreviewPane>["$props"];
async function open(props: Partial<Props> = {}) {
  wrapper = await mountSuspended(PreviewPane, {
    props: { contentRef: { type: "writing", slug: "x" }, data: DATA, body: bodyOf("Hi"), ...props },
  });
  await flushPromises();
}
async function answer(message: PreviewMessage, from: Partial<MessageEventInit> = {}) {
  const init = { data: message, origin: window.location.origin, source: frameWindow as never, ...from };
  window.dispatchEvent(new MessageEvent("message", init));
  await nextTick();
}
async function openReady(props: Partial<Props> = {}) {
  await open(props);
  await answer({ type: "ready" });
}
async function openShown() {
  await openReady();
  await answer({ type: "shown" });
}
const frame = () => wrapper.get("iframe");
const isFrameShown = () => !("hidden" in frame().attributes());
const status = () => wrapper.get('[role="status"]').text();
const select = () => wrapper.get("select");
const mode = (name: string) => wrapper.findAll("label").find((label) => label.text() === name)!.get("input");

beforeEach(() => {
  // The frame is a stand-in here: nothing is requested for it.
  (window as unknown as { happyDOM: { settings: { disableIframePageLoading: boolean } } }).happyDOM.settings.disableIframePageLoading = true;
  vi.spyOn(HTMLIFrameElement.prototype, "contentWindow", "get").mockReturnValue(frameWindow as never);
  clearNuxtData("site");
});
afterEach(() => {
  wrapper.unmount();
  frameWindow.postMessage.mockClear();
  vi.restoreAllMocks();
});

describe("sending", () => {
  it("frames the preview page, and sends nothing before it is ready", async () => {
    await open();
    expect(frame().attributes()).toMatchObject({ src: "/admin/preview", title: "Preview" });
    expect(sent()).toEqual([]);
  });

  it("sends the item in the site theme to its own origin only", async () => {
    await openReady();
    expect(frameWindow.postMessage.mock.calls).toEqual([
      [
        {
          type: "preview",
          view: "post",
          theme: "living-type",
          mode: "dark",
          props: { post: { ...DATA, id: "writing/x", stem: "writing/x", body: bodyOf("Hi") } },
        },
        window.location.origin,
      ],
    ]);
  });

  it("sends every change", async () => {
    await openReady();
    await wrapper.setProps({ body: bodyOf("Changed") });
    expect(lastSent().props.post).toMatchObject({ title: "A post", body: bodyOf("Changed") });
    await wrapper.setProps({ data: { ...DATA, title: "New" } });
    expect(lastSent().props.post).toMatchObject({ title: "New", body: bodyOf("Changed") });
    await select().setValue("departures-board");
    expect(lastSent().theme).toBe("departures-board");
    await mode("Light").setValue(true);
    expect(lastSent()).toMatchObject({ theme: "departures-board", mode: "light" });
    expect(sent()).toHaveLength(5);
  });

  it("sends reactive data as plain data", async () => {
    await openReady({ data: reactive({ ...DATA, tags: ["a", "b"] }), body: reactive(bodyOf("Hi")) });
    expect(frameWindow.postMessage.mock.results.map(({ type }) => type)).toEqual(["return"]);
    expect(lastSent().props.post).toMatchObject({ tags: ["a", "b"], body: bodyOf("Hi") });
  });

  it("sends the latest again when the framed page starts again", async () => {
    await openReady();
    await answer({ type: "ready" });
    expect(sent()).toHaveLength(2);
    expect(sent()[1]).toEqual(sent()[0]);
  });

  it.each([
    ["another origin", { origin: "https://evil.example" }],
    ["another window", { source: window as never }],
    ["no window", { source: null }],
  ])("ignores a message from %s", async (_name, from) => {
    await open();
    await answer({ type: "ready" }, from);
    expect(sent()).toEqual([]);
    await answer({ type: "ready" });
    await answer({ type: "failed", reason: "view", theme: "default" }, from);
    expect(status()).toBe("");
  });

  it("ignores a message without content", async () => {
    const errors = vi.fn();
    window.addEventListener("error", errors);
    await openShown();
    for (const data of [null, "failed", undefined]) await answer(data as never);
    window.removeEventListener("error", errors);
    expect(errors).not.toHaveBeenCalled();
    expect(status()).toBe("");
  });

  it.each([
    ["an unknown theme", { reason: "view", theme: "constructor" }],
    ["no theme", { reason: "theme" }],
    ["an unknown reason", { reason: "other", theme: "default" }],
    ["no reason", { theme: "default" }],
  ])("ignores a failure with %s", async (_name, fields) => {
    await openShown();
    await answer({ type: "failed", ...fields } as never);
    expect(status()).toBe("");
    expect(isFrameShown()).toBe(true);
  });

  it("passes on that the author wants to save", async () => {
    await openShown();
    await answer({ type: "save" });
    expect(wrapper.emitted("save")).toHaveLength(1);
  });

  it("takes no message for its own while the frame has no window", async () => {
    await open();
    vi.spyOn(HTMLIFrameElement.prototype, "contentWindow", "get").mockReturnValue(null);
    await answer({ type: "failed", reason: "view", theme: "default" }, { source: null });
    expect(status()).toBe("");
  });

  it("stops listening when it is gone", async () => {
    await open();
    wrapper.unmount();
    await answer({ type: "ready" });
    expect(sent()).toEqual([]);
  });
});

describe("an invalid draft", () => {
  it("shows the last valid data with the new text", async () => {
    await openReady();
    await wrapper.setProps({ data: { ...DATA, title: "" }, body: bodyOf("Changed") });
    expect(lastSent().props.post).toMatchObject({ title: "A post", body: bodyOf("Changed") });
    expect(status()).toBe("");
  });

  it("says when the preview appears while no data was ever valid", async () => {
    await openReady({ data: { title: "A post" } });
    expect(sent()).toEqual([]);
    expect(status()).toBe(REQUIRED);
    expect(isFrameShown()).toBe(false);
    await wrapper.setProps({ data: DATA });
    expect(sent()).toHaveLength(1);
    expect(status()).toBe("");
    await answer({ type: "shown" });
    expect(isFrameShown()).toBe(true);
  });

  it("does not blame the fields while the first text is still rendering", async () => {
    await openReady({ body: null });
    expect(sent()).toEqual([]);
    expect(status()).toBe("");
  });
});

describe("the choices", () => {
  it("offers every theme and starts on the site's", async () => {
    await open();
    expect(select().findAll("option").map((option) => option.text())).toEqual(["Default", "Living type", "Departures board", "Live system", "X-ray", "Bug hunt", "Query"]);
    expect(select().element.value).toBe("living-type");
  });

  it("names the select and the mode switch", async () => {
    await open();
    expect(wrapper.get(`label[for="${select().attributes("id")}"]`).text()).toBe("Theme");
    expect(wrapper.get("fieldset legend").text()).toBe("Mode");
    expect((mode("Dark").element as HTMLInputElement).checked).toBe(true);
    expect((mode("Light").element as HTMLInputElement).checked).toBe(false);
  });
});

describe("what went wrong", () => {
  it("shows the text's error above the preview, which stays", async () => {
    await openShown();
    await wrapper.setProps({ error: "Too deep" });
    expect(status()).toBe("Too deep");
    expect(isFrameShown()).toBe(true);
    expect(wrapper.html().indexOf("Too deep")).toBeLessThan(wrapper.html().indexOf("<iframe"));
    expect(sent()).toHaveLength(1);
  });

  it("names a theme that did not load, keeps the preview, and forgets it with the next one shown", async () => {
    await openShown();
    await select().setValue("departures-board");
    await answer({ type: "failed", reason: "theme", theme: "departures-board" });
    expect(status()).toBe("The Departures board theme did not load, so the preview has not changed. Choose another theme, or reload the page.");
    expect(isFrameShown()).toBe(true);
    await select().setValue("default");
    await answer({ type: "shown" });
    expect(status()).toBe("");
  });

  it("puts a sentence in place of a view that broke, until one shows again", async () => {
    await openShown();
    await answer({ type: "failed", reason: "view", theme: "living-type" });
    expect(status()).toBe("The Living type theme could not show this page. Change the text or choose another theme to try again.");
    expect(isFrameShown()).toBe(false);
    await select().setValue("default");
    await answer({ type: "shown" });
    expect(status()).toBe("");
    expect(isFrameShown()).toBe(true);
  });

  it("shows no empty frame when the first theme does not load", async () => {
    await openReady();
    await answer({ type: "failed", reason: "theme", theme: "living-type" });
    expect(status()).toMatch(/^The Living type theme did not load/);
    expect(isFrameShown()).toBe(false);
  });

  it("does not bring a broken page back when the next theme does not load", async () => {
    await openShown();
    await answer({ type: "failed", reason: "view", theme: "living-type" });
    await select().setValue("default");
    await answer({ type: "failed", reason: "theme", theme: "default" });
    expect(isFrameShown()).toBe(false);
  });

  it("names the theme that failed, not the one chosen since", async () => {
    await openShown();
    await select().setValue("departures-board");
    await select().setValue("default");
    await answer({ type: "failed", reason: "theme", theme: "departures-board" });
    expect(status()).toMatch(/^The Departures board theme did not load/);
  });
});

describe("a preview that takes long", () => {
  const LOADING = "The preview is still loading. If it does not appear, choose another theme or reload the page.";
  const wait = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
  };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("says so when the framed page never starts", async () => {
    await open();
    await wait(4999);
    expect(status()).toBe("");
    await wait(1);
    expect(status()).toBe(LOADING);
  });

  it("says so 5 s after the first change without an answer, whatever is sent after it", async () => {
    await openShown();
    await wait(60_000);
    expect(status()).toBe("");
    await select().setValue("departures-board");
    await wait(3000);
    await wrapper.setProps({ body: bodyOf("Changed") });
    await wait(1999);
    expect(status()).toBe("");
    await wait(1);
    expect(status()).toBe(LOADING);
    await wrapper.setProps({ body: bodyOf("Changed again") });
    expect(status()).toBe(LOADING);
    expect(isFrameShown()).toBe(true);
  });

  it.each([
    [{ type: "shown" }, ""],
    [{ type: "failed", reason: "theme", theme: "default" }, "The Default theme did not load, so the preview has not changed. Choose another theme, or reload the page."],
  ] as const)("takes the sentence away with the answer %j", async (message, after) => {
    await openReady();
    await wait(5000);
    expect(status()).toBe(LOADING);
    await answer(message);
    expect(status()).toBe(after);
    await wait(60_000);
    expect(status()).toBe(after);
  });

  it("asks for the required fields instead, while they are why there is nothing to show", async () => {
    await openReady({ data: { title: "A post" } });
    await wait(60_000);
    expect(status()).toBe(REQUIRED);
    await wrapper.setProps({ data: DATA });
    expect(status()).toBe("");
    await wait(5000);
    expect(status()).toBe(LOADING);
  });

  it("stops waiting when it is gone", async () => {
    await open();
    wrapper.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
