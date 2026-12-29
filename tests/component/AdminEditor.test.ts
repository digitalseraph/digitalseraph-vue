// @vitest-environment nuxt
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Window } from "happy-dom";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { defineComponent, h } from "vue";
import type { EditableItem, Issue } from "#shared/types/admin";
import type { ContentRef } from "#shared/types/content";
import AdminEditor from "~/components/admin/AdminEditor.vue";
import { DATA, SECRET, draftOf, fakeAdminServer, itemOf, newPostOf } from "../unit/fakeAdminServer";

let server: ReturnType<typeof fakeAdminServer>;
vi.mock("~/composables/useAdminApi", async (original) => ({
  ...(await original<typeof import("~/composables/useAdminApi")>()),
  useAdminApi: () => server.api,
}));

/** Stands in for CodeMirror: a plain field that emits as the editor does. */
let editorMounts = 0;
const MarkdownEditor = defineComponent({
  name: "MarkdownEditor",
  props: { modelValue: { type: String, required: true }, label: { type: String, required: true }, upload: { type: Function, required: true } },
  emits: ["update:modelValue", "uploading", "uploadError"],
  setup(props, { emit }) {
    editorMounts += 1;
    return () =>
      h("textarea", {
        "aria-label": props.label,
        value: props.modelValue,
        onInput: (event: Event) => emit("update:modelValue", (event.target as HTMLTextAreaElement).value),
      });
  },
});
const PreviewPane = defineComponent({
  name: "PreviewPane",
  props: { contentRef: Object, data: Object, body: Object, error: String },
  emits: ["save"],
  setup: () => () => h("div", { class: "preview-stub" }),
});

let wrapper: Awaited<ReturnType<typeof mountSuspended<typeof AdminEditor>>>;
async function open(item: EditableItem = itemOf(), before?: (fake: typeof server) => void) {
  server = fakeAdminServer(item);
  before?.(server);
  wrapper = await mountSuspended(AdminEditor, {
    attachTo: document.body,
    route: "/admin/about",
    props: { contentRef: item.ref as ContentRef },
    global: { stubs: { MarkdownEditor, PreviewPane } },
  });
  await flushPromises();
}

const button = (name: string) => wrapper.findAll("button").find((b) => b.text() === name);
const publishButton = () => button("Publish")!;
const isDisabled = (name: string) => button(name)!.attributes("aria-disabled") === "true";
const press = async (name: string) => {
  await button(name)!.trigger("click");
  await flushPromises();
};
const text = () => wrapper.getComponent(MarkdownEditor);
const type = (value: string) => text().get("textarea").setValue(value);
const field = (label: string) => {
  const found = wrapper.findAll("label").find((l) => l.text() === label)!;
  return wrapper.get(`[id="${found.attributes("for")}"]`);
};
const alerts = () => wrapper.findAll('[role="alert"]').map((alert) => alert.text());
const status = () => wrapper.get("header .admin-status").text();

beforeEach(() => {
  // Node's own localStorage shadows happy-dom's (see tests/unit/theme.test.ts).
  vi.stubGlobal("localStorage", new Window().localStorage);
  editorMounts = 0;
});
afterEach(() => {
  wrapper.unmount();
  clearNuxtState();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("loading", () => {
  it("says that it loads, then shows the item under its title, loaded once", async () => {
    let arrive!: () => void;
    await open(itemOf(), (fake) => (arrive = fake.hold("item")));
    expect(wrapper.get("main").text()).toContain("Loading");
    expect(wrapper.find("form").exists()).toBe(false);
    arrive();
    await flushPromises();
    expect(wrapper.get("main").text()).not.toContain("Loading");
    expect(wrapper.get("h1").text()).toBe("A post");
    expect(field("Title").element).toHaveProperty("value", "A post");
    expect(status()).toBe("Saved");
    expect(server.order().filter((method) => method === "item")).toHaveLength(1);
  });

  it.each([
    [{ type: "about" }, "About"],
    [{ type: "resume" }, "Resume"],
    [{ type: "site" }, "Site settings"],
  ] as const)("names the page of %j", async (ref, name) => {
    await open(itemOf({ ref, bodyMd: ref.type === "about" ? "" : null, data: { title: "Its own" } }));
    expect(wrapper.get("h1").text()).toBe(name);
  });

  it("goes by the slug while an item has no title", async () => {
    await open(newPostOf({ data: { ...DATA, title: " " } }));
    expect(wrapper.get("h1").text()).toBe("a-post");
  });

  it("says that an item does not exist, with the way back", async () => {
    await open(itemOf(), (fake) => fake.deleteElsewhere());
    expect(alerts()).toEqual(["This item does not exist. It may have been deleted."]);
    expect(wrapper.get("main a").attributes("href")).toBe("/admin");
    expect(button("Try again")).toBeUndefined();
    expect(publishButton()).toBeUndefined();
  });

  it("opens a resume that was never saved with empty fields, and saves nothing by itself", async () => {
    await open(itemOf({ ref: { type: "resume" } }), (fake) => fake.deleteElsewhere());
    expect(wrapper.get("form").text()).toContain("Must not be empty");
    expect(wrapper.get("form").text()).not.toContain("Must be filled in");
    expect(server.order()).toEqual(["item"]);
  });

  it("lets the author try again after any other failure", async () => {
    await open(itemOf(), (fake) => fake.next("item", 500, "offline"));
    expect(alerts()).toEqual(["This item did not load. Check the connection, then try again."]);
    await press("Try again");
    expect(alerts()).toHaveLength(1);
    await press("Try again");
    expect(alerts()).toEqual([]);
    expect(field("Title").element).toHaveProperty("value", "A post");
  });
});

describe("the parts", () => {
  it("gives the text and the preview what the author sees", async () => {
    await open();
    await type("Changed  ");
    await field("Title").setValue("New title");
    expect(wrapper.get("h1").text()).toBe("New title");
    expect(text().props("modelValue")).toBe("Changed  ");
    expect(wrapper.getComponent(PreviewPane).props("data")).toMatchObject({ title: "New title" });
  });

  it.each(["site", "resume"] as const)("leaves both out for %s", async (name) => {
    await open(itemOf({ ref: { type: name }, bodyMd: null, data: {} }));
    expect(wrapper.findComponent(MarkdownEditor).exists()).toBe(false);
    expect(wrapper.findComponent(PreviewPane).exists()).toBe(false);
  });
});

describe("publishing", () => {
  it("publish is disabled while the draft is invalid, and says why", async () => {
    await open(newPostOf({ data: { ...DATA, excerpt: "" } }));
    expect(wrapper.get("form").text()).toContain("Must not be empty");
    expect(isDisabled("Publish")).toBe(true);
    const reason = document.getElementById(publishButton().attributes("aria-describedby")!);
    expect(reason!.textContent).toBe("Some fields need a correction before you can publish.");
    await press("Publish");
    expect(server.order()).not.toContain("publish");

    await field("Excerpt").setValue("Now there.");
    expect(isDisabled("Publish")).toBe(false);
    expect(publishButton().attributes("aria-describedby")).toBeUndefined();
  });

  it("publish flushes the autosave first", async () => {
    await open();
    expect(isDisabled("Publish")).toBe(true);
    await type("New");
    expect(status()).toBe("Unsaved changes");
    await press("Publish");
    expect(server.order().filter((method) => method !== "preview")).toEqual(["item", "saveDraft", "publish"]);
    expect(status()).toBe("Saved");
    expect(wrapper.get(".admin-actions").text()).toMatch(/Published at \d/);
    expect(wrapper.text()).not.toContain("cache");
  });

  it("shows the cache warning when purge is not ok, and clears the cache again", async () => {
    await open(draftOf(), (fake) => fake.purgeAnswers("failed"));
    await press("Publish");
    const actions = wrapper.get(".admin-actions");
    expect(actions.text()).toContain(
      "Published, but the cache was not cleared: visitors may see the old page until the next purge (see the admin runbook).",
    );
    await press("Clear the cache again");
    expect(actions.text()).toContain("The cache is still not cleared. Try again later, or see the admin runbook.");
    server.next("purge", "offline");
    await press("Clear the cache again");
    expect(actions.text()).toContain("The cache is still not cleared.");
    server.purgeAnswers("ok");
    await press("Clear the cache again");
    expect(actions.text()).toContain("The cache is cleared.");
    expect(actions.text()).not.toContain("visitors may see the old page");
    expect(button("Clear the cache again")).toBeUndefined();
  });

  const STALE = "visitors may see the old page";

  it("keeps the cache warning through a refused publish and a discard, until the cache is cleared", async () => {
    await open(draftOf(), (fake) => fake.purgeAnswers("failed"));
    await press("Publish");
    await type("More");
    server.refusePublishWith([{ path: ["title"], message: "Bad title" }]);
    await press("Publish");
    expect(alerts()).toContain("Not published: some parts need a correction.");
    expect(wrapper.get(".admin-actions").text()).toContain(STALE);
    expect(wrapper.get(".admin-actions").text()).not.toMatch(/Published at/);

    await press("Discard draft");
    await wrapper.get("dialog form").trigger("submit");
    await flushPromises();
    expect(wrapper.get("main").text()).toContain("Draft discarded");
    expect(wrapper.get(".admin-actions").text()).toContain(STALE);
    server.purgeAnswers("ok");
    await press("Clear the cache again");
    expect(wrapper.get(".admin-actions").text()).not.toContain(STALE);
    expect(wrapper.get(".admin-actions").text()).toContain("The cache is cleared.");
  });

  it("takes the cache warning away with a later publish that cleared it, and shows it again after one that did not", async () => {
    await open(draftOf(), (fake) => fake.purgeAnswers("failed"));
    await press("Publish");
    await type("Two");
    server.purgeAnswers("ok");
    await press("Publish");
    expect(wrapper.get(".admin-actions").text()).toMatch(/Published at/);
    expect(wrapper.text()).not.toContain("cache");
    await type("Three");
    server.purgeAnswers("failed");
    await press("Publish");
    expect(wrapper.get(".admin-actions").text()).toContain(STALE);
  });

  it("shows the cache warning after a publish without an answer, without saying that it worked", async () => {
    await open(draftOf(), (fake) => fake.next("publish", "lost"));
    await press("Publish");
    expect(alerts()).toContain("The server did not answer. The item may or may not be published: reload the page to see.");
    expect(wrapper.get(".admin-actions").text()).toContain(
      "The item may be published and the cache not cleared: visitors may see the old page until the next purge (see the admin runbook).",
    );
    expect(wrapper.get(".admin-actions").text()).not.toContain("Published,");
    await press("Clear the cache again");
    expect(wrapper.get(".admin-actions").text()).toContain("The cache is cleared.");
  });

  it("does not take a purge from before a publish for one after it", async () => {
    await open(draftOf(), (fake) => fake.purgeAnswers("failed"));
    await press("Publish");
    await type("Two");
    const arrive = server.hold("purge");
    await press("Clear the cache again");
    await press("Publish");
    server.purgeAnswers("ok");
    arrive();
    await flushPromises();
    expect(wrapper.get(".admin-actions").text()).toContain(STALE);
  });

  it("puts the issues of a refusal under the fields and next to the text", async () => {
    const issues: Issue[] = [{ path: ["title"], message: "Bad title" }, { path: ["bodyMd"], message: "Too deep" }];
    await open(draftOf(), (fake) => fake.refusePublishWith(issues));
    await press("Publish");
    expect(wrapper.get("form").text()).toContain("Bad title");
    expect(wrapper.get("form").text()).not.toContain("Too deep");
    expect(wrapper.get(".admin-split").text()).toContain("Too deep");
    expect(alerts()).toContain("Not published: some parts need a correction.");
  });

  it("shows a draft that changed elsewhere", async () => {
    await open(draftOf());
    server.saveElsewhere();
    await press("Publish");
    expect(status()).toBe("Changed elsewhere - reload");
    expect(isDisabled("Publish")).toBe(true);
  });
});

describe("discarding", () => {
  it("hides discard for a never-published post", async () => {
    await open(newPostOf());
    expect(button("Discard draft")).toBeUndefined();
  });

  it("asks first, and does nothing when the author changes their mind", async () => {
    await open(draftOf());
    (button("Discard draft")!.element as HTMLElement).focus();
    await press("Discard draft");
    const dialog = wrapper.get("dialog");
    expect(dialog.text()).toContain("Discard the draft?");
    await dialog.findAll("button")[0]!.trigger("click");
    expect(wrapper.find("dialog").exists()).toBe(false);
    expect(server.order()).not.toContain("discard");
    expect(document.activeElement).toBe(button("Discard draft")!.element);
  });

  it("loads the item again and starts the editor fresh", async () => {
    await open(draftOf());
    await type("Gone");
    await press("Discard draft");
    await wrapper.get("dialog form").trigger("submit");
    await flushPromises();
    expect(server.order().filter((method) => method !== "preview")).toEqual(["item", "saveDraft", "discard", "item"]);
    expect(text().props("modelValue")).toBe("Text");
    expect(editorMounts).toBe(2);
    expect(button("Discard draft")).toBeUndefined();
    expect(wrapper.get("main").text()).toContain("Draft discarded");
    expect(document.activeElement).toBe(wrapper.get("h1").element);
  });

  it("lets nothing be typed while it runs, and says when it fails", async () => {
    await open(draftOf());
    server.next("discard", 500);
    const arrive = server.hold("discard");
    await press("Discard draft");
    await wrapper.get("dialog form").trigger("submit");
    await flushPromises();
    expect(wrapper.get(".admin-item").attributes()).toHaveProperty("inert");
    arrive();
    await flushPromises();
    expect(wrapper.get(".admin-item").attributes()).not.toHaveProperty("inert");
    expect(alerts()).toContain("The draft was not discarded. Try again.");
  });
});

describe("deleting", () => {
  const path = () => useRouter().currentRoute.value.path;
  // The first change to a page loads its code.
  const atTheList = () => vi.waitFor(() => expect(path()).toBe("/admin"));
  const confirmButton = () => wrapper.findAll("dialog button").find((b) => b.text() === "Delete")!;
  /** Opens the question, types the slug and confirms. */
  async function confirmDelete() {
    await press("Delete");
    await wrapper.get("dialog input").setValue("a-post");
    await wrapper.get("dialog form").trigger("submit");
    await flushPromises();
  }
  const inert = () => "inert" in wrapper.get(".admin-item").attributes();
  let confirm: ReturnType<typeof vi.fn<() => boolean>>;
  beforeEach(() => {
    confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
  });

  it("delete needs the slug typed", async () => {
    await open(draftOf());
    await press("Delete");
    const dialog = wrapper.get("dialog");
    expect(dialog.get("h2").text()).toBe("Delete this post?");
    expect(confirmButton().attributes()).toHaveProperty("disabled");
    await dialog.get("input").setValue("a-pos");
    await dialog.get("form").trigger("submit");
    expect(server.order()).not.toContain("remove");
    await dialog.get("input").setValue("a-post");
    expect(confirmButton().attributes()).not.toHaveProperty("disabled");
    await dialog.get("form").trigger("submit");
    await flushPromises();
    expect(server.stored()).toBeNull();
    await atTheList();
  });

  it.each([
    ["a new project", newPostOf({ ref: { type: "work", slug: "a-post" } }), "Delete this project?", /^The draft is lost\. It was never published\./],
    ["a published post", itemOf(), "Delete this post?", /^Its public page goes away\./],
    ["a published post with a draft", draftOf(), "Delete this post?", /public page goes away, and the draft with your unpublished changes is lost/],
  ])("says what is lost with %s", async (_name, item, title, message) => {
    await open(item);
    await press("Delete");
    expect(wrapper.get("dialog h2").text()).toBe(title);
    expect(wrapper.get("dialog p").text()).toMatch(message);
  });

  it("counts an edit that is not saved yet as something to lose", async () => {
    await open();
    await type("New");
    await press("Delete");
    expect(wrapper.get("dialog p").text()).toContain("unpublished changes");
  });

  it.each(["about", "resume", "site"] as const)("is not there for %s", async (name) => {
    await open(itemOf({ ref: { type: name }, bodyMd: name === "about" ? "" : null, data: {} }));
    expect(button("Delete")).toBeUndefined();
  });

  it("does nothing when the author changes their mind", async () => {
    await open();
    (button("Delete")!.element as HTMLElement).focus();
    await press("Delete");
    await wrapper.findAll("dialog button")[0]!.trigger("click");
    expect(wrapper.find("dialog").exists()).toBe(false);
    expect(document.activeElement).toBe(button("Delete")!.element);
    expect(server.order()).not.toContain("remove");
  });

  it("works with an invalid form", async () => {
    await open(newPostOf({ data: { ...DATA, excerpt: "" } }));
    expect(isDisabled("Publish")).toBe(true);
    await confirmDelete();
    await atTheList();
  });

  it("is held while a publish runs", async () => {
    await open(draftOf());
    const arrive = server.hold("publish");
    await press("Publish");
    expect(isDisabled("Delete")).toBe(true);
    await press("Delete");
    expect(wrapper.find("dialog").exists()).toBe(false);
    arrive();
    await flushPromises();
    expect(isDisabled("Delete")).toBe(false);
  });

  it("lets nothing be typed or asked from the confirmation on, and saves nothing", async () => {
    await open();
    await type("Unsaved");
    const arrive = server.hold("remove");
    await confirmDelete();
    expect(inert()).toBe(true);
    expect(button("Deleting")!.attributes("aria-disabled")).toBe("true");
    arrive();
    await flushPromises();
    await atTheList();
    expect(inert()).toBe(true);
    wrapper.unmount();
    await flushPromises();
    expect(confirm).not.toHaveBeenCalled();
    expect(server.order()).not.toContain("saveDraft");
  });

  it("goes to the content list also when the author went elsewhere meanwhile", async () => {
    await open();
    const arrive = server.hold("remove");
    await confirmDelete();
    const going = useRouter().push("/admin/resume");
    arrive();
    await going;
    await flushPromises();
    await atTheList();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("works again after a failure, with every edit still there and saved", async () => {
    await open();
    await type("Unsaved");
    server.next("remove", 500);
    await confirmDelete();
    expect(alerts()).toContain("Not deleted. Try again.");
    expect(wrapper.html()).not.toContain(SECRET);
    expect(path()).toBe("/admin/about");
    expect(inert()).toBe(false);
    expect(text().props("modelValue")).toBe("Unsaved");
    await type("Unsaved, then more");
    await vi.waitFor(() => expect(server.stored()).toMatchObject({ bodyMd: "Unsaved, then more" }), 2000);
    expect(status()).toBe("Saved");
    await confirmDelete();
    expect(server.stored()).toBeNull();
  });
});

describe("Ctrl+S", () => {
  const press = async (init: KeyboardEventInit, at: Element = document.body) => {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    at.dispatchEvent(event);
    await flushPromises();
    return event;
  };

  it.each([
    ["Ctrl+S on the page", { key: "s", ctrlKey: true }, () => document.body],
    ["Cmd+S in the text", { key: "s", metaKey: true }, () => wrapper.get("textarea").element],
    ["Ctrl+S with caps lock in the bar", { key: "S", ctrlKey: true }, () => wrapper.get("header a").element],
  ])("saves now and opens no dialog: %s", async (_name, init, at) => {
    await open();
    await type("New");
    const event = await press(init, at());
    expect(event.defaultPrevented).toBe(true);
    expect(server.order()).toContain("saveDraft");
    expect(status()).toBe("Saved");
  });

  it("leaves other keys alone", async () => {
    await open();
    await type("New");
    for (const init of [{ key: "s" }, { key: "s", ctrlKey: true, altKey: true }, { key: "a", ctrlKey: true }]) {
      expect((await press(init)).defaultPrevented).toBe(false);
    }
    expect(server.order()).not.toContain("saveDraft");
  });

  it("works from the preview too, and stops with the page", async () => {
    await open();
    await type("New");
    wrapper.getComponent(PreviewPane).vm.$emit("save");
    await flushPromises();
    expect(status()).toBe("Saved");
    wrapper.unmount();
    expect((await press({ key: "s", ctrlKey: true })).defaultPrevented).toBe(false);
  });
});

describe("uploads", () => {
  it("shows an error as plain text until it is dismissed, and says when uploads run", async () => {
    await open();
    text().vm.$emit("uploading", 1);
    await flushPromises();
    expect(wrapper.get(".admin-split").text()).toContain("Uploading 1 image");
    expect(isDisabled("Publish")).toBe(true);
    text().vm.$emit("uploading", 0);
    text().vm.$emit("uploadError", '"<b>x</b>.png" was not uploaded.');
    await type("![My cat]");
    expect(alerts()).toEqual([expect.stringContaining('"<b>x</b>.png" was not uploaded.')]);
    expect(wrapper.find('[role="alert"] b').exists()).toBe(false);
    await press("Dismiss");
    expect(alerts()).toEqual([]);
    expect(wrapper.get(".admin-split").text()).toContain("Uploads finished");
  });
});

describe("leaving", () => {
  it("saves before a sign-out", async () => {
    await open();
    await type("New");
    await press("Sign out");
    expect(server.stored()).toMatchObject({ bodyMd: "New" });
    expect(server.api.signOut).toHaveBeenCalledOnce();
  });

  it("asks before a sign-out when the text cannot be saved", async () => {
    vi.stubGlobal("confirm", vi.fn(() => false));
    await open();
    server.next("saveDraft", "offline");
    await type("New");
    await press("Sign out");
    expect(server.api.signOut).not.toHaveBeenCalled();
    expect(alerts().join()).toMatch(/did not answer/);
    expect(wrapper.html()).not.toContain(SECRET);
  });

  it("asks before a sign-out and before another page while a publish runs, and keeps its outcome", async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    await open(draftOf(), (fake) => fake.purgeAnswers("failed"));
    const arrive = server.hold("publish");
    await press("Publish");
    await press("Sign out");
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(server.api.signOut).not.toHaveBeenCalled();
    const router = useRouter();
    await router.push("/admin/resume");
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(router.currentRoute.value.path).toBe("/admin/about");
    arrive();
    await flushPromises();
    expect(wrapper.get(".admin-actions").text()).toContain("visitors may see the old page");
  });

  it("asks before another page, not for a place on this one", async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    await open();
    server.next("saveDraft", "offline");
    await type("New");
    const router = useRouter();
    await router.push("/admin/about#admin-main");
    expect(confirm).not.toHaveBeenCalled();
    await router.push("/admin/resume");
    expect(confirm).toHaveBeenCalledOnce();
    expect(router.currentRoute.value.path).toBe("/admin/about");
    await router.push("/admin/resume");
    expect(confirm).toHaveBeenCalledOnce();
    expect(router.currentRoute.value.path).toBe("/admin/resume");
    expect(server.stored()).toMatchObject({ bodyMd: "New" });
  });
});
