// @vitest-environment nuxt
import { EditorView } from "@codemirror/view";
import { mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UploadResult } from "#shared/types/admin";
import MarkdownEditor from "~/components/admin/MarkdownEditor.vue";
import { png, transfer } from "../unit/editorHarness";

const editor = vi.hoisted(() => ({ created: 0, failsToLoad: false }));
vi.mock("~/utils/admin/markdownEditor", async (original) => {
  const real = await original<typeof import("~/utils/admin/markdownEditor")>();
  return {
    ...real,
    createMarkdownEditor(options: Parameters<typeof real.createMarkdownEditor>[0]) {
      if (editor.failsToLoad) throw new Error("Failed to fetch dynamically imported module");
      editor.created += 1;
      return real.createMarkdownEditor(options);
    },
  };
});

let wrapper: VueWrapper;
const upload = vi.fn<(file: File) => Promise<UploadResult>>();

/** Mounts the editor with a parent that keeps what it emits, as a page with v-model does. */
function open(modelValue = "") {
  wrapper = mount(MarkdownEditor, {
    attachTo: document.body,
    props: {
      modelValue,
      label: "Body",
      upload,
      "onUpdate:modelValue": (value: string) => wrapper.setProps({ modelValue: value }),
    },
  });
}
async function openReady(modelValue = "") {
  open(modelValue);
  await vi.waitFor(() => expect(wrapper.find(".cm-content").exists()).toBe(true));
}
const view = () => EditorView.findFromDOM(wrapper.element as HTMLElement)!;
const text = () => view().state.doc.toString();
const updates = () => (wrapper.emitted("update:modelValue") ?? []).map(([value]) => value);
const button = (name: string) => wrapper.findAll("button").find((b) => b.text() === name)!;

beforeEach(() => {
  editor.created = 0;
  editor.failsToLoad = false;
  upload.mockReset();
});
afterEach(() => {
  wrapper.unmount();
  vi.restoreAllMocks();
});

describe("while the editor loads", () => {
  it("shows the text, read only, with the tools off", async () => {
    open("My text");
    const field = wrapper.get("textarea");
    expect(field.element.value).toBe("My text");
    expect(field.attributes()).toMatchObject({ "aria-label": "Body", readonly: "" });
    expect(wrapper.findAll("button").every((b) => b.element.disabled)).toBe(true);
    await vi.waitFor(() => expect(wrapper.find("textarea").exists()).toBe(false));
    expect(text()).toBe("My text");
    expect(wrapper.findAll("button").some((b) => b.element.disabled)).toBe(false);
  });

  it("takes a text that arrives meanwhile", async () => {
    open("");
    await wrapper.setProps({ modelValue: "Loaded" });
    await vi.waitFor(() => expect(wrapper.find(".cm-content").exists()).toBe(true));
    expect(text()).toBe("Loaded");
    expect(updates()).toEqual([]);
  });

  it("keeps the focus of an author who was already in the field", async () => {
    open("My text");
    wrapper.get("textarea").element.focus();
    await vi.waitFor(() => expect(wrapper.find(".cm-content").exists()).toBe(true));
    expect(document.activeElement).toBe(view().contentDOM);
  });

  it("creates nothing when the page is left first", async () => {
    open();
    wrapper.unmount();
    await import("~/utils/admin/markdownEditor");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(editor.created).toBe(0);
  });
});

describe("when the editor does not load", () => {
  it("says so and lets the author go on in a plain field", async () => {
    editor.failsToLoad = true;
    open("My text");
    await vi.waitFor(() => expect(wrapper.find('[role="alert"]').exists()).toBe(true));
    expect(wrapper.get('[role="alert"]').text()).toBe(
      "The editor did not load. You can go on writing here, without the tools and without adding images. Reload the page to try again.",
    );
    const field = wrapper.get("textarea");
    expect(field.element.readOnly).toBe(false);
    await field.setValue("My text, longer");
    expect(updates()).toEqual(["My text, longer"]);
    expect(wrapper.text()).not.toContain("Tab indents");
    expect(button("Bold").element.disabled).toBe(true);
  });
});

describe("the text", () => {
  it("emits what the author types and keeps the cursor when it comes back", async () => {
    await openReady("a");
    view().dispatch({ changes: { from: 1, insert: "b" }, selection: { anchor: 2 } });
    await wrapper.vm.$nextTick();
    expect(updates()).toEqual(["ab"]);
    expect(view().state.selection.main.head).toBe(2);
  });

  it("takes an outside change without emitting it", async () => {
    await openReady("a");
    await wrapper.setProps({ modelValue: "discarded\r\nto this" });
    expect(text()).toBe("discarded\nto this");
    expect(updates()).toEqual([]);
  });
});

describe("the toolbar", () => {
  it("names each tool and shows its shortcut", async () => {
    await openReady();
    expect(wrapper.findAll("button").map((b) => [b.text(), b.attributes("title")])).toEqual([
      ["Bold", "Bold (Ctrl+B)"],
      ["Italic", "Italic (Ctrl+I)"],
      ["Link", "Link (Ctrl+K)"],
      ["Code", "Code (Ctrl+E)"],
      ["H1", "Heading 1 (Ctrl+Alt+1)"],
      ["H2", "Heading 2 (Ctrl+Alt+2)"],
      ["H3", "Heading 3 (Ctrl+Alt+3)"],
    ]);
  });

  it("shows the keys of a Mac on a Mac", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)");
    await openReady();
    expect(button("Bold").attributes("title")).toBe("Bold (Cmd+B)");
    expect(button("H1").attributes("title")).toBe("Heading 1 (Cmd+Option+1)");
  });

  it.each([
    ["Bold", "**word**"],
    ["Italic", "*word*"],
    ["Link", "[word](url)"],
    ["Code", "`word`"],
    ["H1", "# word"],
    ["H2", "## word"],
    ["H3", "### word"],
  ])("%s works on the selection and returns the focus", async (name, expected) => {
    await openReady("word");
    view().dispatch({ selection: { anchor: 0, head: 4 } });
    // Pressing the mouse on a button would take the focus, and with it the selection, from the text.
    const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    button(name).element.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    await button(name).trigger("click");
    expect(text()).toBe(expected);
    expect(document.activeElement).toBe(view().contentDOM);
  });
});

it("the text points at a visible hint about leaving the editor", async () => {
  await openReady();
  const hint = document.getElementById(view().contentDOM.getAttribute("aria-describedby")!)!;
  expect(hint.textContent!.trim()).toBe("Tab indents. To leave the editor, press Escape, then Tab.");
  expect(hint.hidden).toBe(false);
});

describe("uploads", () => {
  const paste = () =>
    view().contentDOM.dispatchEvent(
      Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData: transfer([png()]) }),
    );

  it("emits the number that is running, and the image", async () => {
    upload.mockResolvedValue({ key: "a.png", url: "/media/a.png" });
    await openReady();
    paste();
    expect(wrapper.emitted("uploading")).toEqual([[1]]);
    await vi.waitFor(() => expect(wrapper.emitted("uploading")).toEqual([[1], [0]]));
    expect(updates().at(-1)).toBe("![shot](/media/a.png)");
  });

  it("emits a sentence for a failed one and never its error", async () => {
    upload.mockRejectedValue(Object.assign(new Error("secret"), { statusCode: 415 }));
    const log = vi.spyOn(console, "error");
    await openReady();
    paste();
    await vi.waitFor(() => expect(wrapper.emitted("uploadError")).toHaveLength(1));
    expect(wrapper.emitted("uploadError")).toEqual([['"shot.png" is not a supported image. Use PNG, JPEG, GIF, WebP or AVIF.']]);
    expect(text()).toBe("");
    expect(log).not.toHaveBeenCalled();
  });

  it("is quiet when the page is left during one", async () => {
    let answer!: (result: UploadResult) => void;
    upload.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const warn = vi.spyOn(console, "warn");
    await openReady();
    paste();
    await vi.waitFor(() => expect(upload).toHaveBeenCalled());
    const listeners = { "onUpdate:modelValue": vi.fn(), onUploading: vi.fn(), onUploadError: vi.fn() };
    await wrapper.setProps(listeners);
    wrapper.unmount();
    answer({ key: "a.png", url: "/media/a.png" });
    await new Promise((resolve) => setTimeout(resolve));
    for (const listener of Object.values(listeners)) expect(listener).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});

it("a file dropped beside the editor does not replace the page", async () => {
  await openReady();
  const event = Object.assign(new Event("drop", { bubbles: true, cancelable: true }), { dataTransfer: { types: ["Files"] } });
  document.body.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
});
