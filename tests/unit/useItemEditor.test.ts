// @vitest-environment nuxt
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, type EffectScope } from "vue";
import type { EditableItem } from "#shared/types/admin";
import { siteSchema } from "#shared/schemas";
import { AUTOSAVE_DELAY_MS } from "~/composables/useAutosave";
import { useItemEditor } from "~/composables/useItemEditor";
import { DATA, SECRET, draftOf, fakeAdminServer, itemOf, newPostOf } from "./fakeAdminServer";

const settle = () => vi.advanceTimersByTimeAsync(0);
const pause = () => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
const titled = (title: string) => ({ ...DATA, title });
const PLACEHOLDER = "![Uploading shot.png](#upload-0123abcd)";

let scope: EffectScope;
let logged: unknown[][];

/** The editor for an item, with a form that says the data is valid. */
function open(item: EditableItem = itemOf()) {
  const server = fakeAdminServer(item);
  const editor = scope.run(() => useItemEditor(item, server.api))!;
  editor.valid.value = true;
  return { server, editor };
}
const problems = ({ saveProblem, problem }: ReturnType<typeof useItemEditor>) => [saveProblem.value, problem.value].join(" ");

beforeEach(() => {
  vi.useFakeTimers();
  scope = effectScope();
  logged = [];
  for (const method of ["error", "warn", "log"] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void logged.push(args));
  }
});
afterEach(() => {
  scope.stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
  expect(logged).toEqual([]);
});

describe("starting", () => {
  it("holds the item, and saves nothing until the author edits", async () => {
    const { server, editor } = open(draftOf());
    await pause();
    expect(editor.data.value).toEqual(DATA);
    expect(editor.bodyMd.value).toBe("Text");
    expect(editor.state.value).toBe("saved");
    expect(server.calls).toEqual([]);
  });

  it("starts an item that was never saved from an empty record of its schema", async () => {
    const { server, editor } = open(
      itemOf({ ref: { type: "site" }, status: "draft", data: {}, bodyMd: null, neverPublished: true, publishedAt: null }),
    );
    expect(editor.data.value).toEqual({ board: { name: "", title: "", status: "" } });
    expect(siteSchema.safeParse(editor.data.value).success).toBe(false);
    await pause();
    expect(server.calls).toEqual([]);
  });

  it("keeps a draft as it is, however little it holds", () => {
    const { editor } = open(newPostOf({ data: { title: "Only this" } }));
    expect(editor.data.value).toEqual({ title: "Only this" });
  });
});

describe("saving", () => {
  it("sends the data and the text as they are, with both stamps, and goes on from the new one", async () => {
    const { server, editor } = open(draftOf());
    const data = { excerpt: " spaces ", title: "Z first" };
    const bodyMd = "Two spaces  \n\tand a tab\r\n\n\n";
    editor.edit({ data });
    editor.edit({ bodyMd });
    await pause();
    expect(server.saves()).toEqual([{ data, bodyMd, base: 900, basePublishedAt: 500 }]);
    expect(Object.keys(server.saves()[0]!.data)).toEqual(["excerpt", "title"]);
    editor.edit({ data: titled("Two") });
    await pause();
    expect(server.saves()[1]).toMatchObject({ base: 1001, basePublishedAt: 500 });
    expect(editor.state.value).toBe("saved");
  });

  it("sends no text for an item without one", async () => {
    const { server, editor } = open(itemOf({ ref: { type: "resume" }, bodyMd: null }));
    editor.edit({ data: { summary: "x" } });
    await pause();
    expect(server.saves()[0]).not.toHaveProperty("bodyMd");
  });

  it("saves an edit made during a save with the stamp of that save, and drops its issues", async () => {
    const { server, editor } = open();
    server.answerSavesWith([{ path: ["title"], message: "Old" }]);
    const arrive = server.hold("saveDraft");
    editor.edit({ data: titled("One") });
    await pause();
    editor.edit({ data: titled("Two") });
    const before = editor.issues.value;
    arrive();
    await settle();
    expect(editor.issues.value).toBe(before);
    await pause();
    expect(server.saves().map(({ base }) => base)).toEqual([null, 1001]);
    expect(server.stored()).toMatchObject({ data: titled("Two") });
    expect(editor.issues.value).toEqual([{ path: ["title"], message: "Old" }]);
  });

  it("gives a new list of issues for each answer, and the same one in between", async () => {
    const { editor } = open();
    editor.edit({ data: titled("One") });
    await pause();
    const first = editor.issues.value;
    editor.edit({ data: titled("Two") });
    expect(editor.issues.value).toBe(first);
    await pause();
    expect(editor.issues.value).not.toBe(first);
  });

  it("never writes an answer into the form or the text", async () => {
    const { editor } = open();
    const data = titled("One");
    editor.edit({ data, bodyMd: "Mine" });
    await pause();
    expect(editor.data.value).toBe(data);
    expect(editor.bodyMd.value).toBe("Mine");
  });

  it.each([
    [undefined, /did not answer/],
    [400, /too long/],
    [401, /session has ended/],
    [500, /not saved/i],
  ] as const)("says why a save failed with %s, without the error itself", async (status, sentence) => {
    const { server, editor } = open();
    server.next("saveDraft", status ?? "offline");
    editor.edit({ bodyMd: "Mine" });
    await pause();
    expect(editor.state.value).toBe("failed");
    expect(editor.saveProblem.value).toMatch(sentence);
    expect(editor.saveProblem.value).not.toContain(SECRET);
    expect(editor.bodyMd.value).toBe("Mine");
    expect(await editor.flush()).toBe(true);
    expect(editor.saveProblem.value).toBeNull();
  });

  it("says that the item was deleted elsewhere, and keeps the text", async () => {
    const { server, editor } = open(draftOf());
    server.deleteElsewhere();
    editor.edit({ bodyMd: "Mine" });
    await pause();
    expect(editor.state.value).toBe("failed");
    expect(editor.saveProblem.value).toBe("This item was deleted elsewhere. Copy your text before you leave.");
    expect(editor.bodyMd.value).toBe("Mine");
  });
});

describe("a save whose answer is lost", () => {
  it("is found on the server when it is tried again", async () => {
    const { server, editor } = open(draftOf());
    server.next("saveDraft", "lost");
    editor.edit({ data: titled("One"), bodyMd: "One  " });
    await pause();
    expect(editor.state.value).toBe("failed");
    expect(await editor.flush()).toBe(true);
    expect(server.order()).toEqual(["saveDraft", "saveDraft", "item"]);
    // The stamp is the server's, so the next save goes through.
    editor.edit({ data: titled("Two") });
    expect(await editor.flush()).toBe(true);
    expect(server.order()).toEqual(["saveDraft", "saveDraft", "item", "saveDraft"]);
    expect(server.stored()).toMatchObject({ data: titled("Two"), bodyMd: "One  " });
  });

  it("does not stop the edit after it, which is stored", async () => {
    const { server, editor } = open(draftOf());
    server.next("saveDraft", "lost");
    editor.edit({ data: titled("One") });
    await pause();
    editor.edit({ data: titled("Two") });
    await pause();
    expect(editor.state.value).toBe("saved");
    expect(server.stored()).toMatchObject({ data: titled("Two") });
    expect(server.saves().map(({ base }) => base)).toEqual([900, 900, 1001]);
  });

  it("is still found after more saves that did not arrive", async () => {
    const { server, editor } = open(draftOf());
    server.next("saveDraft", "lost", "offline", "offline");
    for (const title of ["One", "Two", "Three", "Four"]) {
      editor.edit({ data: titled(title) });
      await pause();
    }
    expect(editor.state.value).toBe("saved");
    expect(server.stored()).toMatchObject({ data: titled("Four") });
  });

  it("is a conflict when another tab saved after it", async () => {
    const { server, editor } = open(draftOf());
    server.next("saveDraft", "lost");
    editor.edit({ data: titled("One") });
    await pause();
    server.saveElsewhere();
    editor.edit({ data: titled("Two") });
    await pause();
    expect(editor.state.value).toBe("conflict");
    expect(server.stored()).toMatchObject({ data: titled("Elsewhere") });
    expect(editor.data.value).toEqual(titled("Two"));
    expect(server.order()).toEqual(["saveDraft", "saveDraft", "item"]);
  });

  it("is a conflict when the item was published since", async () => {
    const { server, editor } = open(draftOf());
    server.next("saveDraft", "lost");
    editor.edit({ data: titled("One") });
    await pause();
    server.publishElsewhere();
    server.saveElsewhere({ data: titled("One") });
    expect(await editor.flush()).toBe(false);
    expect(editor.state.value).toBe("conflict");
  });

  it("is no excuse for a text that only looks alike", async () => {
    const { server, editor } = open(draftOf());
    server.next("saveDraft", "offline");
    editor.edit({ bodyMd: "Mine" });
    await pause();
    server.saveElsewhere({ data: DATA, bodyMd: "Mine  " });
    expect(await editor.flush()).toBe(false);
    expect(server.stored()).toMatchObject({ bodyMd: "Mine  " });
  });

  it("stays unsaved while the server cannot be asked", async () => {
    const { server, editor } = open(draftOf());
    server.next("saveDraft", "lost");
    server.next("item", "offline");
    editor.edit({ data: titled("One") });
    await pause();
    expect(await editor.flush()).toBe(false);
    expect(editor.state.value).toBe("failed");
    expect(await editor.flush()).toBe(true);
  });
});

describe("a save that reaches the server late", () => {
  it.each([
    ["with a draft", draftOf()],
    ["without one", itemOf()],
  ])("does not win over the save after it, for an item %s", async (_name, item) => {
    const { server, editor } = open(item);
    const arrive = server.arriveLate("saveDraft");
    editor.edit({ bodyMd: "One" });
    await pause();
    expect(editor.state.value).toBe("failed");
    editor.edit({ bodyMd: "Two" });
    await pause();
    arrive();
    expect(server.stored()).toMatchObject({ bodyMd: "Two" });
    editor.edit({ bodyMd: "Three" });
    await pause();
    expect(editor.state.value).toBe("saved");
    expect(server.stored()).toMatchObject({ bodyMd: "Three" });
  });
});

describe("a change made elsewhere", () => {
  it("is a conflict: nothing is overwritten and nothing more is sent", async () => {
    const { server, editor } = open(draftOf());
    server.saveElsewhere();
    editor.edit({ bodyMd: "Mine" });
    await pause();
    editor.edit({ bodyMd: "Mine too" });
    await pause();
    expect(editor.state.value).toBe("conflict");
    expect(server.order()).toEqual(["saveDraft", "item"]);
    expect(server.stored()).toMatchObject({ data: titled("Elsewhere"), bodyMd: "Text" });
    expect(editor.bodyMd.value).toBe("Mine too");
  });
});

describe("why Publish is held", () => {
  it("is not for a valid draft", () => {
    const { editor } = open(draftOf());
    expect(editor.publishHold.value).toBeNull();
    expect(editor.canPublish.value).toBe(true);
  });

  it("is not for an edit that waits to be saved", () => {
    const { editor } = open();
    editor.edit({ bodyMd: "Changed" });
    expect(editor.canPublish.value).toBe(true);
  });

  it("names the fields, an upload, an unfinished image and nothing to publish", async () => {
    const { editor } = open();
    expect(editor.publishHold.value).toBe("There are no changes to publish.");
    editor.edit({ bodyMd: PLACEHOLDER });
    expect(editor.publishHold.value).toMatch(/image in the text is not finished/);
    editor.onUploading(1);
    expect(editor.publishHold.value).toBe("An image is still uploading.");
    editor.valid.value = false;
    expect(editor.publishHold.value).toBe("Some fields need a correction before you can publish.");
    expect(editor.canPublish.value).toBe(false);
    editor.valid.value = true;
    editor.onUploading(0);
    editor.edit({ bodyMd: "Done" });
    expect(editor.publishHold.value).toBeNull();
  });

  it("names a conflict", async () => {
    const { server, editor } = open(draftOf());
    server.saveElsewhere();
    editor.edit({ bodyMd: "Mine" });
    await pause();
    expect(editor.publishHold.value).toMatch(/changed elsewhere/);
    await editor.publish();
    expect(server.order()).not.toContain("publish");
  });
});

describe("publishing", () => {
  it("saves first, then publishes with the stamp of that save", async () => {
    const { server, editor } = open();
    server.purgeAnswers("failed");
    editor.edit({ bodyMd: "New" });
    await editor.publish();
    expect(server.order()).toEqual(["saveDraft", "publish"]);
    expect(server.api.publish).toHaveBeenCalledWith({ type: "writing", slug: "a-post" }, 1001);
    expect(editor.published.value).toEqual({ at: 1002, purge: "failed" });
    expect(editor.publishHold.value).toBe("There are no changes to publish.");
    expect(editor.busy.value).toBeNull();
  });

  it("goes on from the stamps of the publish", async () => {
    const { server, editor } = open(newPostOf());
    await editor.publish();
    editor.edit({ bodyMd: "Next" });
    await pause();
    expect(server.saves()).toMatchObject([{ base: null, basePublishedAt: 1001 }]);
    expect(editor.canPublish.value).toBe(true);
    expect(editor.canDiscard.value).toBe(true);
  });

  it("publishes once for two quick clicks", async () => {
    const { server, editor } = open(draftOf());
    await Promise.all([editor.publish(), editor.publish()]);
    editor.edit({ bodyMd: "New" });
    void editor.publish();
    await editor.publish();
    await settle();
    expect(server.order().filter((method) => method === "publish")).toHaveLength(2);
  });

  it("does not publish what could not be saved", async () => {
    const { server, editor } = open(draftOf());
    server.next("saveDraft", "offline");
    editor.edit({ bodyMd: "New" });
    await editor.publish();
    expect(server.order()).toEqual(["saveDraft"]);
    expect(editor.problem.value).toBe("Not published: your last changes are not saved.");
    expect(editor.busy.value).toBeNull();
  });

  it("publishes an edit made while it saves, all of it saved before", async () => {
    const { server, editor } = open();
    const arrive = server.hold("saveDraft");
    editor.edit({ bodyMd: "One" });
    const publishing = editor.publish();
    await settle();
    editor.edit({ bodyMd: "One and two" });
    arrive();
    await publishing;
    expect(server.order()).toEqual(["saveDraft", "saveDraft", "publish"]);
    expect(server.stored()).toMatchObject({ bodyMd: "One and two", hasDraft: false });
    expect(editor.published.value).not.toBeNull();
  });

  it("stops when an upload starts while it saves", async () => {
    const { server, editor } = open();
    const arrive = server.hold("saveDraft");
    editor.edit({ bodyMd: "One" });
    const publishing = editor.publish();
    await settle();
    editor.onUploading(1);
    editor.edit({ bodyMd: `One ${PLACEHOLDER}` });
    arrive();
    await publishing;
    expect(server.order()).toEqual(["saveDraft", "saveDraft"]);
    expect(editor.publishHold.value).toBe("An image is still uploading.");
  });

  it("saves an edit made while it runs after it, with its stamps, as a new draft", async () => {
    const { server, editor } = open(draftOf());
    const arrive = server.hold("publish");
    const publishing = editor.publish();
    await settle();
    editor.edit({ bodyMd: "After" });
    await pause();
    expect(server.order()).toEqual(["publish"]);
    arrive();
    await publishing;
    await settle();
    expect(server.saves()).toMatchObject([{ bodyMd: "After", base: null, basePublishedAt: 1001 }]);
    expect(editor.state.value).toBe("saved");
    expect(editor.canPublish.value).toBe(true);
    expect(server.stored()).toMatchObject({ hasDraft: true, bodyMd: "After" });
  });

  it("saves an edit with the stamps of the publish when the editor goes away during it", async () => {
    const { server, editor } = open(draftOf());
    const arrive = server.hold("publish");
    void editor.publish();
    await settle();
    editor.edit({ bodyMd: "After" });
    scope.stop();
    await settle();
    expect(server.order()).toEqual(["publish"]);
    arrive();
    await settle();
    expect(server.saves()).toEqual([{ data: DATA, bodyMd: "After", base: null, basePublishedAt: 1001 }]);
    expect(server.stored()).toMatchObject({ hasDraft: true, bodyMd: "After", publishedAt: 1001 });
  });

  it("still saves an edit when the publish did not get through", async () => {
    const { server, editor } = open(draftOf());
    server.next("publish", "offline");
    const arrive = server.hold("publish");
    const publishing = editor.publish();
    await settle();
    editor.edit({ bodyMd: "After" });
    await pause();
    arrive();
    await publishing;
    await settle();
    expect(server.stored()).toMatchObject({ bodyMd: "After", hasDraft: true });
    expect(editor.problem.value).toMatch(/may or may not be published/);
  });

  it("says that the item may be published when no answer came", async () => {
    const { server, editor } = open(draftOf());
    server.next("publish", "lost");
    await editor.publish();
    expect(editor.problem.value).toBe("The server did not answer. The item may or may not be published: reload the page to see.");
    expect(editor.published.value).toBeNull();
    editor.edit({ bodyMd: "After" });
    await pause();
    expect(editor.state.value).toBe("conflict");
    expect(problems(editor)).toContain("may or may not be published");
  });

  it("shows the issues of a refusal at the fields and at the text", async () => {
    const { server, editor } = open(draftOf());
    const field = { path: ["title"], message: "Bad title" };
    server.refusePublishWith([field, { path: ["bodyMd"], message: "Too deep" }]);
    await editor.publish();
    expect(editor.issues.value).toEqual([field]);
    expect(editor.bodyIssues.value).toEqual(["Too deep"]);
    expect(editor.problem.value).toBe("Not published: some parts need a correction.");

    // A save says nothing about the text, so the text's issue stays until the text changes.
    editor.edit({ data: titled("Better") });
    await pause();
    expect(editor.bodyIssues.value).toEqual(["Too deep"]);
    editor.edit({ bodyMd: "Flat" });
    expect(editor.bodyIssues.value).toEqual([]);
  });

  it("drops the issues of a refusal when something was edited since", async () => {
    const { server, editor } = open(draftOf());
    server.refusePublishWith([{ path: ["title"], message: "Bad title" }, { path: ["bodyMd"], message: "Too deep" }]);
    const arrive = server.hold("publish");
    const publishing = editor.publish();
    await settle();
    editor.edit({ bodyMd: "Flat" });
    arrive();
    await publishing;
    expect(editor.issues.value).toEqual([]);
    expect(editor.bodyIssues.value).toEqual([]);
  });

  it("reports a draft that changed elsewhere as a conflict", async () => {
    const { server, editor } = open(draftOf());
    server.saveElsewhere();
    await editor.publish();
    expect(editor.state.value).toBe("conflict");
    expect(editor.canPublish.value).toBe(false);
    expect(server.stored()).toMatchObject({ hasDraft: true });
  });

  it.each([
    ["publishElsewhere", /nothing to publish/i],
    ["deleteElsewhere", /deleted elsewhere/],
  ] as const)("says so after %s", async (change, sentence) => {
    const { server, editor } = open(draftOf());
    server[change]();
    await editor.publish();
    expect(editor.problem.value).toMatch(sentence);
    expect(editor.published.value).toBeNull();
  });

  it("forgets the last outcome when it starts again", async () => {
    const { server, editor } = open(draftOf());
    server.next("publish", "offline");
    await editor.publish();
    const arrive = server.hold("publish");
    void editor.publish();
    await settle();
    expect(editor.problem.value).toBeNull();
    expect(editor.busy.value).toBe("publish");
    expect(editor.canPublish.value).toBe(false);
    arrive();
    await settle();
    expect(editor.published.value).not.toBeNull();
  });
});

describe("discarding", () => {
  it.each([
    ["a published item without a draft", itemOf(), false],
    ["a published item with a draft", draftOf(), true],
    ["an item that was never published", newPostOf(), false],
  ])("is offered for %s: %#", (_name, item, isOffered) => {
    expect(open(item).editor.hasDiscard.value).toBe(isOffered);
  });

  it("saves first, then discards with the stamp of that save", async () => {
    const { server, editor } = open(draftOf());
    editor.edit({ bodyMd: "Gone" });
    expect(await editor.discard()).toBe(true);
    expect(server.order()).toEqual(["saveDraft", "discard"]);
    expect(server.api.discard).toHaveBeenCalledWith({ type: "writing", slug: "a-post" }, 1001);
    expect(server.stored()).toMatchObject({ hasDraft: false, bodyMd: "Text" });
  });

  it("does not go on after a failed save", async () => {
    const { server, editor } = open(draftOf());
    server.next("saveDraft", "offline");
    editor.edit({ bodyMd: "Mine" });
    expect(await editor.discard()).toBe(false);
    expect(server.order()).toEqual(["saveDraft"]);
    expect(editor.problem.value).toBe("Not discarded: your last changes are not saved.");
    expect(editor.busy.value).toBeNull();
  });

  it("is held while an upload runs or a publish does", async () => {
    const { server, editor } = open(draftOf());
    editor.onUploading(1);
    expect(await editor.discard()).toBe(false);
    editor.onUploading(0);
    const arrive = server.hold("publish");
    void editor.publish();
    await settle();
    expect(await editor.discard()).toBe(false);
    arrive();
    await settle();
    expect(server.order()).toEqual(["publish"]);
  });

  it("reports a draft that changed elsewhere as a conflict", async () => {
    const { server, editor } = open(draftOf());
    server.saveElsewhere();
    expect(await editor.discard()).toBe(false);
    expect(editor.state.value).toBe("conflict");
  });

  it("says that the draft may be gone when no answer came", async () => {
    const { server, editor } = open(draftOf());
    server.next("discard", "lost");
    expect(await editor.discard()).toBe(false);
    expect(editor.problem.value).toBe("The server did not answer. The draft may or may not be discarded: reload the page to see.");
  });

  it("brings nothing back when the editor goes away after it", async () => {
    const { server, editor } = open(draftOf());
    expect(await editor.discard()).toBe(true);
    editor.edit({ bodyMd: "Late" });
    scope.stop();
    await settle();
    expect(server.stored()).toMatchObject({ hasDraft: false, bodyMd: "Text" });
  });
});

describe("leaving", () => {
  /** happy-dom has no `confirm`. */
  function answers(answer: boolean) {
    const confirm = vi.fn(() => answer);
    vi.stubGlobal("confirm", confirm);
    return confirm;
  }
  afterEach(() => vi.unstubAllGlobals());

  it("saves first and does not ask", async () => {
    const confirm = answers(false);
    const { server, editor } = open();
    editor.edit({ bodyMd: "Mine" });
    expect(await editor.mayLeave()).toBe(true);
    expect(server.stored()).toMatchObject({ bodyMd: "Mine" });
    expect(confirm).not.toHaveBeenCalled();
  });

  it.each([true, false])("waits for a save that is failing, then asks: %s", async (answer) => {
    const confirm = answers(answer);
    const { server, editor } = open();
    server.next("saveDraft", "offline");
    const arrive = server.hold("saveDraft");
    editor.edit({ bodyMd: "Mine" });
    await pause();
    const leaving = editor.mayLeave();
    await settle();
    expect(confirm).not.toHaveBeenCalled();
    server.next("saveDraft", "offline");
    arrive();
    expect(await leaving).toBe(answer);
    expect(confirm).toHaveBeenCalledExactlyOnceWith("Your last changes are not saved. Leave without them?");
  });

  const CONFLICT = "This item was changed elsewhere, and your version is only on this page. Leave without it?";
  const PUBLISHING = "This item is still being published. If you leave now, you will not see whether it worked. Leave anyway?";
  const UNSAVED = "Your last changes are not saved. Leave without them?";
  /** Whether the browser asks before it closes the tab. */
  const asksOnClose = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

  it("asks after a conflict", async () => {
    const confirm = answers(false);
    const { server, editor } = open(draftOf());
    server.saveElsewhere();
    editor.edit({ bodyMd: "Mine" });
    expect(await editor.mayLeave()).toBe(false);
    expect(confirm).toHaveBeenCalledExactlyOnceWith(CONFLICT);
  });

  // The page says to copy the text, then to reload it, so a reload is not held up.
  it.each(["publish", "discard"] as const)("asks after a conflict that a %s found, but not before a reload", async (action) => {
    const confirm = answers(false);
    const { server, editor } = open(draftOf());
    server.saveElsewhere();
    await editor[action]();
    expect(editor.state.value).toBe("conflict");
    expect(await editor.mayLeave()).toBe(false);
    expect(confirm).toHaveBeenCalledExactlyOnceWith(CONFLICT);
    expect(asksOnClose()).toBe(false);
  });

  it.each([true, false])("asks at once while a publish runs: %s", async (answer) => {
    const confirm = answers(answer);
    const { server, editor } = open(draftOf());
    const arrive = server.hold("publish");
    const publishing = editor.publish();
    await settle();
    expect(await editor.mayLeave()).toBe(answer);
    expect(confirm).toHaveBeenCalledExactlyOnceWith(PUBLISHING);
    arrive();
    await publishing;
    expect(await editor.mayLeave()).toBe(true);
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("asks about a publish before it waits for an edit made since, then about that edit", async () => {
    const confirm = answers(true);
    const { server, editor } = open(draftOf());
    const arrive = server.hold("publish");
    void editor.publish();
    await settle();
    editor.edit({ bodyMd: "After" });
    server.next("saveDraft", "offline");
    const leaving = editor.mayLeave();
    await settle();
    expect(confirm.mock.calls).toEqual([[PUBLISHING]]);
    arrive();
    expect(await leaving).toBe(true);
    expect(confirm.mock.calls).toEqual([[PUBLISHING], [UNSAVED]]);
  });

  it("saves an edit made during a publish before it goes", async () => {
    const confirm = answers(true);
    const { server, editor } = open(draftOf());
    const arrive = server.hold("publish");
    void editor.publish();
    await settle();
    editor.edit({ bodyMd: "After" });
    const leaving = editor.mayLeave();
    arrive();
    expect(await leaving).toBe(true);
    expect(confirm).toHaveBeenCalledOnce();
    expect(server.stored()).toMatchObject({ bodyMd: "After" });
  });

  it("asks before the tab closes while a publish runs", async () => {
    const { server, editor } = open(draftOf());
    expect(asksOnClose()).toBe(false);
    const arrive = server.hold("publish");
    const publishing = editor.publish();
    await settle();
    expect(asksOnClose()).toBe(true);
    arrive();
    await publishing;
    expect(asksOnClose()).toBe(false);
  });

  it("asks before the tab closes while an image uploads, though all is saved", () => {
    const { editor } = open();
    editor.onUploading(2);
    expect(asksOnClose()).toBe(true);
    editor.onUploading(1);
    expect(asksOnClose()).toBe(true);
    editor.onUploading(0);
    expect(asksOnClose()).toBe(false);
    editor.onUploading(1);
    scope.stop();
    expect(asksOnClose()).toBe(false);
  });

  it("asks while an image uploads", async () => {
    const confirm = answers(true);
    const { editor } = open();
    editor.onUploading(1);
    expect(await editor.mayLeave()).toBe(true);
    expect(confirm).toHaveBeenCalledExactlyOnceWith(
      "An image is still uploading. If you leave now, it will be missing from the text. Leave anyway?",
    );
  });
});

describe("uploads", () => {
  const file = new File(["x"], "shot.png");

  it("says when they start and finish", () => {
    const { editor } = open();
    expect(editor.uploadStatus.value).toBe("");
    editor.onUploading(1);
    expect(editor.uploadStatus.value).toBe("Uploading 1 image");
    editor.onUploading(2);
    expect(editor.uploadStatus.value).toBe("Uploading 2 images");
    editor.onUploading(0);
    expect(editor.uploadStatus.value).toBe("Uploads finished");
  });

  it("keeps every error until the author dismisses them", () => {
    const { editor } = open();
    editor.onUploadError("One failed");
    editor.onUploadError("Two failed");
    editor.edit({ bodyMd: "![My cat]" });
    expect(editor.uploadErrors.value.map(({ message }) => message)).toEqual(["One failed", "Two failed"]);
    editor.dismissUploadErrors();
    expect(editor.uploadErrors.value).toEqual([]);
  });

  it("drops an error when a later upload succeeds, not one that ran beside it", async () => {
    const { editor } = open();
    editor.onUploading(2);
    editor.onUploading(1);
    editor.onUploadError("One failed");
    expect(await editor.upload(file)).toEqual({ key: "k.png", url: "/media/k.png" });
    editor.onUploading(0);
    expect(editor.uploadErrors.value).toHaveLength(1);

    editor.onUploading(1);
    await editor.upload(file);
    expect(editor.uploadErrors.value).toEqual([]);
  });

  it("keeps an error when the later upload fails too", async () => {
    const { server, editor } = open();
    editor.onUploading(1);
    editor.onUploading(0);
    editor.onUploadError("One failed");
    server.next("upload", 415);
    editor.onUploading(1);
    await expect(editor.upload(file)).rejects.toMatchObject({ statusCode: 415 });
    expect(editor.uploadErrors.value).toHaveLength(1);
  });
});
