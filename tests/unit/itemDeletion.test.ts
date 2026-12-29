// @vitest-environment nuxt
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, type EffectScope } from "vue";
import type { EditableItem } from "#shared/types/admin";
import { AUTOSAVE_DELAY_MS } from "~/composables/useAutosave";
import { useCacheWarning } from "~/composables/useCacheWarning";
import { useItemEditor } from "~/composables/useItemEditor";
import { SECRET, draftOf, fakeAdminServer, itemOf, newPostOf } from "./fakeAdminServer";

const settle = () => vi.advanceTimersByTimeAsync(0);
const pause = (ms = AUTOSAVE_DELAY_MS) => vi.advanceTimersByTimeAsync(ms);

let scope: EffectScope;
let confirm: ReturnType<typeof vi.fn<() => boolean>>;

function open(item: EditableItem = draftOf()) {
  const server = fakeAdminServer(item);
  const editor = scope.run(() => useItemEditor(item, server.api))!;
  editor.valid.value = true;
  return { server, editor };
}
const warning = () => {
  const { state, done } = useCacheWarning(fakeAdminServer().api);
  return [state.value, done.value];
};
/** Whether the browser asks before it closes the tab. */
const asksOnClose = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

beforeEach(() => {
  vi.useFakeTimers();
  scope = effectScope();
  confirm = vi.fn(() => false);
  vi.stubGlobal("confirm", confirm);
});
afterEach(() => {
  scope.stop();
  clearNuxtState();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("when an item can be deleted", () => {
  it.each(["about", "resume", "site"] as const)("is never for %s", async (type) => {
    const { server, editor } = open(itemOf({ ref: { type }, bodyMd: null, data: {} }));
    expect(editor.hasDelete).toBe(false);
    expect(await editor.remove()).toBe(false);
    expect(server.order()).toEqual([]);
  });

  it.each(["work", "writing"] as const)("is with an invalid form, for %s", async (type) => {
    const { server, editor } = open(newPostOf({ ref: { type, slug: "a-post" } }));
    editor.valid.value = false;
    expect(editor.hasDelete).toBe(true);
    expect(await editor.remove()).toBe(true);
    expect(server.api.remove).toHaveBeenCalledExactlyOnceWith(type, "a-post");
  });

  it("is after a conflict", async () => {
    const { server, editor } = open();
    server.saveElsewhere();
    editor.edit({ bodyMd: "Mine" });
    await pause();
    expect(editor.state.value).toBe("conflict");
    expect(await editor.remove()).toBe(true);
    expect(server.stored()).toBeNull();
  });

  it("is not during a publish, a discard or an upload", async () => {
    const { server, editor } = open();
    editor.onUploading(1);
    expect(editor.canDelete.value).toBe(false);
    expect(await editor.remove()).toBe(false);
    editor.onUploading(0);
    for (const action of ["publish", "discard"] as const) {
      server.next(action, 500);
      const arrive = server.hold(action);
      const running = editor[action]();
      await settle();
      expect(editor.canDelete.value, action).toBe(false);
      expect(await editor.remove(), action).toBe(false);
      arrive();
      await running;
    }
    expect(server.order()).toEqual(["publish", "discard"]);
    expect(editor.canDelete.value).toBe(true);
  });
});

describe("deleting", () => {
  it("saves nothing first, and nothing after", async () => {
    const { server, editor } = open();
    editor.edit({ bodyMd: "Unsaved" });
    const arrive = server.hold("remove");
    const deleting = editor.remove();
    await pause(10_000);
    expect(editor.busy.value).toBe("delete");
    editor.edit({ bodyMd: "Later" });
    await pause(10_000);
    arrive();
    expect(await deleting).toBe(true);
    scope.stop();
    await pause(10_000);
    expect(server.order()).toEqual(["remove"]);
    expect(server.stored()).toBeNull();
  });

  it.each([
    ["is stored", () => {}],
    ["gets no answer", (server: ReturnType<typeof fakeAdminServer>) => server.next("saveDraft", "offline")],
    ["finds a conflict", (server: ReturnType<typeof fakeAdminServer>) => server.saveElsewhere()],
  ])("waits for a save that runs, and goes on when it %s", async (_name, before) => {
    const { server, editor } = open();
    before(server);
    const arrive = server.hold("saveDraft");
    editor.edit({ bodyMd: "One" });
    await pause();
    // Edited again, so that another save would follow the running one.
    editor.edit({ bodyMd: "Two" });
    await pause();
    const deleting = editor.remove();
    await pause(10_000);
    expect(server.order()).toEqual(["saveDraft"]);
    arrive();
    expect(await deleting).toBe(true);
    await pause(10_000);
    expect(server.order().filter((method) => method !== "item")).toEqual(["saveDraft", "remove"]);
    expect(editor.problem.value).toBeNull();
  });

  it("deletes once for two clicks", async () => {
    const { server, editor } = open();
    const answers = await Promise.all([editor.remove(), editor.remove()]);
    expect(answers).toEqual([true, false]);
    expect(await editor.remove()).toBe(false);
    expect(server.order()).toEqual(["remove"]);
  });

  it("holds Publish and Discard", async () => {
    const { server, editor } = open();
    const arrive = server.hold("remove");
    const deleting = editor.remove();
    await settle();
    await editor.publish();
    expect(await editor.discard()).toBe(false);
    arrive();
    await deleting;
    await editor.publish();
    expect(server.order()).toEqual(["remove"]);
  });

  it("counts an item that is gone already as deleted", async () => {
    const { server, editor } = open();
    server.deleteElsewhere();
    expect(await editor.remove()).toBe(true);
    expect(editor.problem.value).toBeNull();
    expect(warning()[0]).toBe("fine");
  });
});

describe("leaving after Delete is confirmed", () => {
  it("asks nothing once the item is gone", async () => {
    const { editor } = open();
    editor.edit({ bodyMd: "Unsaved" });
    expect(asksOnClose()).toBe(true);
    await editor.remove();
    expect(asksOnClose()).toBe(false);
    expect(await editor.mayLeave()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("asks nothing after a conflict either", async () => {
    const { server, editor } = open();
    server.saveElsewhere();
    editor.edit({ bodyMd: "Mine" });
    await pause();
    await editor.remove();
    expect(asksOnClose()).toBe(false);
    expect(await editor.mayLeave()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("waits for the answer while it runs, and then goes", async () => {
    const { server, editor } = open();
    editor.edit({ bodyMd: "Unsaved" });
    const arrive = server.hold("remove");
    void editor.remove();
    const left = vi.fn();
    void editor.mayLeave().then(left);
    await pause(10_000);
    expect(left).not.toHaveBeenCalled();
    expect(asksOnClose()).toBe(false);
    arrive();
    await settle();
    expect(left).toHaveBeenCalledExactlyOnceWith(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("saves the text before it goes when the delete failed", async () => {
    const { server, editor } = open();
    editor.edit({ bodyMd: "Unsaved" });
    server.next("remove", 500);
    const arrive = server.hold("remove");
    void editor.remove();
    const leaving = editor.mayLeave();
    arrive();
    expect(await leaving).toBe(true);
    expect(server.stored()).toMatchObject({ bodyMd: "Unsaved" });
    expect(confirm).not.toHaveBeenCalled();
  });

  it("goes without a question when Delete is confirmed while the page waits for a save", async () => {
    const { server, editor } = open();
    const arrive = server.hold("saveDraft");
    editor.edit({ bodyMd: "One" });
    const leaving = editor.mayLeave();
    await settle();
    editor.edit({ bodyMd: "Two" });
    const deleting = editor.remove();
    arrive();
    expect(await leaving).toBe(true);
    expect(await deleting).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    expect(server.order()).toEqual(["saveDraft", "remove"]);
  });
});

describe("a delete that failed", () => {
  it.each([
    ["offline", "The server did not answer. The item may or may not be deleted: reload the page to see."],
    [401, "Not deleted. Your session has ended. Copy your text, then sign in again."],
    [500, "Not deleted. Try again."],
  ] as const)("says so after %s, and the editor works again", async (fate, sentence) => {
    const { server, editor } = open();
    editor.edit({ bodyMd: "Unsaved" });
    server.next("remove", fate);
    expect(await editor.remove()).toBe(false);
    expect(editor.problem.value).toBe(sentence);
    expect(editor.problem.value).not.toContain(SECRET);
    expect(editor.busy.value).toBeNull();
    expect(asksOnClose()).toBe(true);
    expect(editor.bodyMd.value).toBe("Unsaved");

    // What was not saved before is saved without another edit, and so is the next edit.
    await pause();
    expect(server.stored()).toMatchObject({ bodyMd: "Unsaved" });
    editor.edit({ bodyMd: "Next" });
    await pause();
    expect(server.stored()).toMatchObject({ bodyMd: "Next" });
    expect(editor.state.value).toBe("saved");
    expect(await editor.remove()).toBe(true);
  });

  it("goes on from the stamp of a save that ran when it was confirmed", async () => {
    const { server, editor } = open();
    server.next("remove", 500);
    const arrive = server.hold("saveDraft");
    editor.edit({ bodyMd: "One" });
    await pause();
    editor.edit({ bodyMd: "Two" });
    const deleting = editor.remove();
    arrive();
    expect(await deleting).toBe(false);
    await pause();
    expect(server.saves().map(({ bodyMd, base }) => [bodyMd, base])).toEqual([["One", 900], ["Two", 1001]]);
    expect(editor.state.value).toBe("saved");
  });

  it("does not bring back an item that was deleted without an answer", async () => {
    const { server, editor } = open();
    editor.edit({ bodyMd: "Unsaved" });
    server.next("remove", "lost");
    expect(await editor.remove()).toBe(false);
    await pause();
    expect(server.stored()).toBeNull();
    expect(editor.saveProblem.value).toMatch(/deleted elsewhere/);
    expect(editor.bodyMd.value).toBe("Unsaved");
    expect(await editor.remove()).toBe(true);
  });

  it("saves the text when the editor is gone by then", async () => {
    const { server, editor } = open();
    editor.edit({ bodyMd: "Unsaved" });
    server.next("remove", 500);
    const arrive = server.hold("remove");
    void editor.remove();
    await settle();
    scope.stop();
    await settle();
    expect(server.order()).toEqual(["remove"]);
    arrive();
    await settle();
    expect(server.stored()).toMatchObject({ bodyMd: "Unsaved" });
  });
});

describe("the cache", () => {
  it.each([
    ["a published item", draftOf(), "stale"],
    ["an item that was never public", newPostOf(), "fine"],
  ])("is reported after the delete of %s", async (_name, item, expected) => {
    const { server, editor } = open(item);
    server.purgeAnswers("failed");
    await editor.remove();
    expect(warning()[0]).toBe(expected);
  });

  it.each([
    ["publish", "Published"],
    ["remove", "Deleted"],
  ] as const)("is reported after a %s that ends when the editor is gone", async (action, done) => {
    const { server, editor } = open();
    server.purgeAnswers("failed");
    const arrive = server.hold(action);
    void editor[action]();
    await settle();
    scope.stop();
    arrive();
    await settle();
    expect(warning()).toEqual(["stale", done]);
  });

  it("counts as not cleared when a delete without an answer has worked after all", async () => {
    const { server, editor } = open();
    server.next("remove", "lost", 500);
    expect(await editor.remove()).toBe(false);
    expect(await editor.remove()).toBe(false);
    expect(warning()[0]).toBe("fine");
    expect(await editor.remove()).toBe(true);
    expect(warning()).toEqual(["stale", "Deleted"]);
  });

  it("stays as it was when that item was never public", async () => {
    const { server, editor } = open(newPostOf());
    server.next("remove", "lost");
    await editor.remove();
    expect(await editor.remove()).toBe(true);
    expect(warning()[0]).toBe("fine");
  });

  it("stays as it was when the server had answered the first try", async () => {
    const { server, editor } = open();
    server.next("remove", 500);
    await editor.remove();
    server.deleteElsewhere();
    expect(await editor.remove()).toBe(true);
    expect(warning()[0]).toBe("fine");
  });

  it.each(["lost", "offline"] as const)("counts as not cleared after a publish without an answer: %s", async (fate) => {
    const { server, editor } = open();
    server.next("publish", fate);
    await editor.publish();
    expect(warning()).toEqual(["stale", "Unknown"]);
  });

  it("is settled by the next publish that clears it, and not by one that is refused", async () => {
    const { server, editor } = open();
    server.next("publish", "lost", "offline");
    await editor.publish();
    // The first one had worked, so the server has nothing left to publish.
    await editor.publish();
    await editor.publish();
    expect(editor.problem.value).toMatch(/nothing to publish/);
    expect(warning()).toEqual(["stale", "Unknown"]);
  });

  it("is not reported after a publish that was refused", async () => {
    const { server, editor } = open();
    server.purgeAnswers("failed");
    server.refusePublishWith([{ path: ["title"], message: "Bad" }]);
    await editor.publish();
    expect(warning()[0]).toBe("fine");
  });
});
