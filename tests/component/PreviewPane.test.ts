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
const isFrameShown = () => frame().element.style.display !== "none";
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
    await answer({ type: "failed", reason: "view" }, from);
    expect(status()).toBe("");
  });

  it("takes no message for its own while the frame has no window", async () => {
    await open();
    vi.spyOn(HTMLIFrameElement.prototype, "contentWindow", "get").mockReturnValue(null);
    await answer({ type: "failed", reason: "view" }, { source: null });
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
    expect(select().findAll("option").map((option) => option.text())).toEqual(["Default", "Living type", "Departures board"]);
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
    await answer({ type: "failed", reason: "theme" });
    expect(status()).toBe("The Departures board theme did not load, so the preview has not changed. Choose another theme, or reload the page.");
    expect(isFrameShown()).toBe(true);
    await select().setValue("default");
    await answer({ type: "shown" });
    expect(status()).toBe("");
  });

  it("puts a sentence in place of a view that broke, until one shows again", async () => {
    await openShown();
    await answer({ type: "failed", reason: "view" });
    expect(status()).toBe("The Living type theme could not show this page. Change the text or choose another theme to try again.");
    expect(isFrameShown()).toBe(false);
    await select().setValue("default");
    await answer({ type: "shown" });
    expect(status()).toBe("");
    expect(isFrameShown()).toBe(true);
  });

  it("shows no empty frame when the first theme does not load", async () => {
    await openReady();
    await answer({ type: "failed", reason: "theme" });
    expect(status()).toMatch(/^The Living type theme did not load/);
    expect(isFrameShown()).toBe(false);
  });

  it("does not bring a broken page back when the next theme does not load", async () => {
    await openShown();
    await answer({ type: "failed", reason: "view" });
    await select().setValue("default");
    await answer({ type: "failed", reason: "theme" });
    expect(isFrameShown()).toBe(false);
  });
});
