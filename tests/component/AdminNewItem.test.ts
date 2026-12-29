// @vitest-environment nuxt
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import AdminNewItem from "~/components/admin/AdminNewItem.vue";
import { SECRET, fakeAdminServer } from "../unit/fakeAdminServer";

let server: ReturnType<typeof fakeAdminServer>;
vi.mock("~/composables/useAdminApi", async (original) => ({
  ...(await original<typeof import("~/composables/useAdminApi")>()),
  useAdminApi: () => server.api,
}));
const { navigateTo } = vi.hoisted(() => ({ navigateTo: vi.fn() }));
mockNuxtImport("navigateTo", () => navigateTo);

let wrapper: Awaited<ReturnType<typeof mountSuspended<typeof AdminNewItem>>>;
const opener = () => wrapper.get("button");
const dialog = () => wrapper.find("dialog");
const field = (label: string) => {
  const found = wrapper.findAll("label").find((l) => l.text() === label)!;
  return wrapper.get<HTMLInputElement>(`[id="${found.attributes("for")}"]`);
};
const title = () => field("Title");
const slug = () => field("Slug");
/** The text that a screen reader reads with a field. */
const noteOf = (input: ReturnType<typeof field>) =>
  (input.attributes("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
const submit = async () => {
  await wrapper.get("form").trigger("submit");
  await flushPromises();
};
const changes = () => wrapper.emitted("changed")?.length ?? 0;

async function mount(type: "work" | "writing" = "writing") {
  wrapper = await mountSuspended(AdminNewItem, { attachTo: document.body, props: { type } });
}
async function open(type: "work" | "writing" = "writing") {
  await mount(type);
  opener().element.focus();
  await opener().trigger("click");
}

beforeEach(() => {
  server = fakeAdminServer();
  navigateTo.mockReset();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 0, 2, 23, 30) });
  vi.spyOn(HTMLDialogElement.prototype, "showModal");
});
afterEach(() => {
  wrapper.unmount();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the dialog", () => {
  it.each([
    ["work", "New project"],
    ["writing", "New post"],
  ] as const)("opens for %s as a modal, named, with the focus on the title", async (type, name) => {
    await mount(type);
    expect(opener().text()).toBe(name);
    expect(dialog().exists()).toBe(false);
    await opener().trigger("click");
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalledOnce();
    expect(document.getElementById(dialog().attributes("aria-labelledby")!)!.textContent).toBe(name);
    expect(document.activeElement).toBe(title().element);
  });

  // Escape closes a dialog in the browser itself, which then fires `close`.
  it.each([
    ["Cancel", () => wrapper.findAll("button").find((b) => b.text() === "Cancel")!.trigger("click")],
    ["Escape", () => (dialog().element as HTMLDialogElement).close()],
  ])("closes on %s, gives the focus back and has the lists loaded again", async (_name, close) => {
    await open();
    await title().setValue("Typed");
    await close();
    await flushPromises();
    expect(dialog().exists()).toBe(false);
    expect(document.activeElement).toBe(opener().element);
    expect(changes()).toBe(1);
    expect(server.order()).toEqual([]);
    await opener().trigger("click");
    expect(title().element.value).toBe("");
  });
});

describe("the slug", () => {
  it("starts with today's date for a post, and follows the title", async () => {
    await open("writing");
    expect(slug().element.value).toBe("");
    await title().setValue("Hello");
    expect(slug().element.value).toBe("2026-01-02-hello");
    await title().setValue("Hello, World!");
    expect(slug().element.value).toBe("2026-01-02-hello-world");
  });

  it("is the title alone for a project", async () => {
    await open("work");
    await title().setValue("Hello, World!");
    expect(slug().element.value).toBe("hello-world");
  });

  it("stays as the author typed it, also when that is empty", async () => {
    await open();
    await title().setValue("Hello");
    await slug().setValue("mine");
    await title().setValue("Hello again");
    expect(slug().element.value).toBe("mine");
    await slug().setValue("");
    await title().setValue("Hello once more");
    expect(slug().element.value).toBe("");
  });

  it("says that the author has to type it when the title offers none", async () => {
    await open();
    expect(noteOf(slug())).not.toContain("no letter or digit");
    await title().setValue("日本語");
    expect(slug().element.value).toBe("");
    expect(noteOf(slug())).toContain("The title has no letter or digit that a slug can use. Type the slug yourself.");
    await slug().setValue("japanese");
    expect(noteOf(slug())).not.toContain("no letter or digit");
  });
});

describe("what cannot be sent", () => {
  it("is said next to each field, and nothing is sent", async () => {
    await open();
    await title().setValue("   ");
    await slug().setValue("Not a slug");
    await submit();
    expect(noteOf(title())).toBe("Enter a title.");
    expect(noteOf(slug())).toContain("Use lowercase letters, digits and hyphens only");
    expect(title().attributes("aria-invalid")).toBe("true");
    expect(slug().attributes("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(title().element);
    expect(server.order()).toEqual([]);
  });

  it("moves the focus to the slug when only that is wrong, and forgets an error once its field changes", async () => {
    await open();
    await title().setValue("Good");
    await slug().setValue("Bad slug");
    await submit();
    expect(document.activeElement).toBe(slug().element);
    await title().setValue("Good title");
    expect(slug().attributes("aria-invalid")).toBe("true");
    await slug().setValue("good");
    expect(slug().attributes("aria-invalid")).toBeUndefined();
    expect(noteOf(slug())).not.toContain("lowercase");
  });
});

describe("an error at a field", () => {
  const alerts = () => wrapper.findAll('[role="alert"]').map((alert) => alert.text());

  it("is announced when its field has the focus already", async () => {
    await open();
    await title().setValue("Good");
    await slug().setValue("Bad slug");
    slug().element.focus();
    await submit();
    expect(alerts()).toEqual([expect.stringMatching(/^Use lowercase letters/)]);
    expect(noteOf(slug())).toContain("Use lowercase letters");
  });

  it("is not announced as well when the focus moves to its field, which reads it", async () => {
    await open();
    await slug().setValue("Bad slug");
    wrapper.get<HTMLButtonElement>('button[type="submit"]').element.focus();
    await submit();
    expect(document.activeElement).toBe(title().element);
    // The focus reads the title's error, and nothing else would tell of the slug's.
    expect(noteOf(title())).toBe("Enter a title.");
    expect(alerts()).toEqual([expect.stringMatching(/^Use lowercase letters/)]);
  });

  it("is announced for a taken slug that was sent from its own field", async () => {
    await server.api.create("writing", "taken", { title: "Older", today: "2026-01-02" });
    await open();
    await title().setValue("Hello");
    await slug().setValue("taken");
    slug().element.focus();
    await submit();
    expect(alerts()).toEqual(["That slug is taken"]);
  });
});

describe("creating", () => {
  it("sends the title and the slug without the spaces around them, then opens the editor", async () => {
    await open("writing");
    await title().setValue("  Hello  ");
    await slug().setValue(" my-slug ");
    await submit();
    expect(server.api.create).toHaveBeenCalledExactlyOnceWith("writing", "my-slug", { title: "Hello", today: "2026-01-02" });
    expect(navigateTo).toHaveBeenCalledExactlyOnceWith("/admin/writing/my-slug");
  });

  it.each(["work", "writing"] as const)("sends the date of the slug for %s, also when midnight has passed since", async (type) => {
    await open(type);
    await title().setValue("Hello");
    vi.setSystemTime(new Date(2026, 0, 3, 0, 5));
    await title().setValue("Hello again");
    await submit();
    const suggested = type === "work" ? "hello-again" : "2026-01-02-hello-again";
    expect(server.api.create).toHaveBeenCalledExactlyOnceWith(type, suggested, { title: "Hello again", today: "2026-01-02" });
  });

  it("stays as it is while the editor loads", async () => {
    navigateTo.mockReturnValue(new Promise(() => {}));
    await open();
    await title().setValue("Hello");
    await submit();
    expect(navigateTo).toHaveBeenCalledOnce();
    await submit();
    expect(server.order()).toEqual(["create"]);
    expect(title().element.readOnly).toBe(true);
    expect(slug().element.readOnly).toBe(true);
    expect(wrapper.get('button[type="submit"]').text()).toBe("Creating");
  });

  it.each([
    ["throws", () => Promise.reject(new Error(SECRET))],
    ["is refused", () => Promise.resolve(new Error("aborted"))],
  ])("says that the item is there when the way to its editor %s, and does not offer to create it again", async (_name, answer) => {
    navigateTo.mockImplementation(answer);
    await open();
    await title().setValue("Hello");
    await submit();
    expect(wrapper.get('[role="alert"]').text()).toBe(
      "Created, but the editor did not open. Close this, then open the item from the list.",
    );
    expect(wrapper.html()).not.toContain(SECRET);
    expect(wrapper.find('button[type="submit"]').exists()).toBe(false);
    expect(title().element.readOnly).toBe(true);
    expect(slug().element.readOnly).toBe(true);
    await submit();
    expect(server.order()).toEqual(["create"]);
    const close = wrapper.findAll("dialog button").find((b) => b.text() === "Close")!;
    expect(document.activeElement).toBe(close.element);
    await close.trigger("click");
    await flushPromises();
    expect(dialog().exists()).toBe(false);
    expect(changes()).toBe(1);
  });

  it("creates once for two quick submits, and lets nothing be typed meanwhile", async () => {
    await open();
    await title().setValue("Hello");
    const arrive = server.hold("create");
    await submit();
    await submit();
    expect(server.order()).toEqual(["create"]);
    expect(title().element.readOnly).toBe(true);
    expect(slug().element.readOnly).toBe(true);
    expect(wrapper.get('button[type="submit"]').text()).toBe("Creating");
    arrive();
    await flushPromises();
    expect(server.order()).toEqual(["create"]);
    expect(navigateTo).toHaveBeenCalledOnce();
  });

  it("says at the slug that it is taken, and keeps what was typed", async () => {
    server.listsAre({ work: [], writing: [] });
    await server.api.create("writing", "2026-01-02-hello", { title: "Older", today: "2026-01-02" });
    await open();
    await title().setValue("Hello");
    await submit();
    expect(noteOf(slug())).toContain("That slug is taken");
    expect(document.activeElement).toBe(slug().element);
    expect(title().element.value).toBe("Hello");
    expect(slug().element.value).toBe("2026-01-02-hello");
    expect(navigateTo).not.toHaveBeenCalled();
    await slug().setValue("2026-01-02-hello-2");
    expect(noteOf(slug())).not.toContain("taken");
    await submit();
    expect(navigateTo).toHaveBeenCalledExactlyOnceWith("/admin/writing/2026-01-02-hello-2");
  });

  it.each([
    [400, /^Not created/],
    [401, /session has ended/],
    [500, /^Not created/],
  ])("shows a fixed sentence for %s, and can be tried again", async (status, sentence) => {
    await open();
    await title().setValue("Hello");
    server.next("create", status);
    await submit();
    expect(wrapper.get('[role="alert"]').text()).toMatch(sentence);
    expect(wrapper.html()).not.toContain(SECRET);
    expect(title().element.value).toBe("Hello");
    await submit();
    expect(navigateTo).toHaveBeenCalledOnce();
  });

  it("says that the item may exist when no answer came; the next try finds it taken", async () => {
    await open();
    await title().setValue("Hello");
    server.next("create", "lost");
    await submit();
    expect(wrapper.get('[role="alert"]').text()).toMatch(/may or may not be created/);
    await submit();
    expect(noteOf(slug())).toContain("That slug is taken");
    expect(wrapper.text()).not.toContain("may or may not");
    (dialog().element as HTMLDialogElement).close();
    await flushPromises();
    expect(changes()).toBe(1);
  });
});

describe("a dialog that is closed while it creates", () => {
  it("goes nowhere, and has the lists loaded again once the answer is there", async () => {
    await open();
    await title().setValue("Hello");
    const arrive = server.hold("create");
    await submit();
    (dialog().element as HTMLDialogElement).close();
    await flushPromises();
    expect(changes()).toBe(1);
    arrive();
    await flushPromises();
    expect(changes()).toBe(2);
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("leaves a dialog opened since alone", async () => {
    await open();
    await title().setValue("Hello");
    const arrive = server.hold("create");
    await submit();
    (dialog().element as HTMLDialogElement).close();
    await flushPromises();
    await opener().trigger("click");
    await title().setValue("Another");
    arrive();
    await flushPromises();
    expect(navigateTo).not.toHaveBeenCalled();
    expect(title().element.value).toBe("Another");
    expect(title().element.readOnly).toBe(false);
  });

  it("goes nowhere when the author has left the page", async () => {
    await open();
    await title().setValue("Hello");
    const arrive = server.hold("create");
    await submit();
    wrapper.unmount();
    arrive();
    await flushPromises();
    expect(navigateTo).not.toHaveBeenCalled();
  });
});
