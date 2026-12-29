// @vitest-environment nuxt
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, type EffectScope } from "vue";
import { AUTOSAVE_DELAY_MS, useAutosave } from "~/composables/useAutosave";

type Outcome = "saved" | "conflict";
type Attempt = { value: string; resolve: (outcome: Outcome) => void; reject: (error: Error) => void };

let scope: EffectScope;
/** Every call of the save function, in order. A test answers each one itself. */
let attempts: Attempt[];

function start(opts?: { delayMs?: number }) {
  const save = (value: string) =>
    new Promise<Outcome>((resolve, reject) => {
      attempts.push({ value, resolve, reject });
    });
  return scope.run(() => useAutosave(save, opts))!;
}

const values = () => attempts.map((attempt) => attempt.value);
const settle = () => vi.advanceTimersByTimeAsync(0);
const wait = (ms = AUTOSAVE_DELAY_MS) => vi.advanceTimersByTimeAsync(ms);
async function answer(index: number, outcome: Outcome | Error) {
  const attempt = attempts[index]!;
  if (outcome instanceof Error) attempt.reject(outcome);
  else attempt.resolve(outcome);
  await settle();
}
const offline = new Error("offline");

/** Whether the browser would ask before this page closes. */
function asksBeforeLeaving(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

beforeEach(() => {
  vi.useFakeTimers();
  scope = effectScope();
  attempts = [];
});

afterEach(() => {
  scope.stop();
  vi.useRealTimers();
});

describe("the delay", () => {
  it("saves 800 ms after the last edit, once", async () => {
    const { schedule } = start();
    schedule("a");
    await wait(799);
    schedule("ab");
    await wait(799);
    expect(values()).toEqual([]);
    await wait(1);
    expect(values()).toEqual(["ab"]);
    await answer(0, "saved");
    await wait(10_000);
    expect(values()).toEqual(["ab"]);
  });

  it("takes another delay", async () => {
    const { schedule } = start({ delayMs: 50 });
    schedule("a");
    await wait(49);
    expect(values()).toEqual([]);
    await wait(1);
    expect(values()).toEqual(["a"]);
  });
});

describe("the state", () => {
  it("is unsaved while waiting and saved after", async () => {
    const { state, schedule } = start();
    expect(state.value).toBe("saved");
    schedule("a");
    expect(state.value).toBe("unsaved");
    await wait();
    expect(state.value).toBe("unsaved");
    await answer(0, "saved");
    expect(state.value).toBe("saved");
  });

  it("marks failed and retries on the next edit", async () => {
    const { state, schedule } = start();
    schedule("a");
    await wait();
    await answer(0, offline);
    expect(state.value).toBe("failed");
    await wait(10_000);
    expect(values()).toEqual(["a"]);

    schedule("ab");
    expect(state.value).toBe("unsaved");
    await wait();
    expect(values()).toEqual(["a", "ab"]);
    await answer(1, "saved");
    expect(state.value).toBe("saved");
  });

  it("is failed too when the save function throws before it returns a promise", async () => {
    const { state, schedule } = scope.run(() =>
      useAutosave<string>(() => {
        throw offline;
      }),
    )!;
    schedule("a");
    await wait();
    expect(state.value).toBe("failed");
  });
});

describe("an edit during a save", () => {
  it("queues only the latest value during a save", async () => {
    const { schedule } = start();
    schedule("a");
    await wait();
    schedule("ab");
    await wait();
    schedule("abc");
    await wait();
    expect(values()).toEqual(["a"]);
    await answer(0, "saved");
    expect(values()).toEqual(["a", "abc"]);
  });

  it("ends unsaved, then saved after its own save", async () => {
    const { state, schedule } = start();
    schedule("a");
    await wait();
    schedule("ab");
    await answer(0, "saved");
    expect(state.value).toBe("unsaved");
    // Its own 800 ms still count.
    expect(values()).toEqual(["a"]);
    await wait();
    expect(values()).toEqual(["a", "ab"]);
    expect(state.value).toBe("unsaved");
    await answer(1, "saved");
    expect(state.value).toBe("saved");
  });

  it("is a new edit also when it is the same value", async () => {
    const { state, schedule } = start();
    schedule("a");
    await wait();
    schedule("a");
    await answer(0, "saved");
    expect(state.value).toBe("unsaved");
    await wait();
    expect(values()).toEqual(["a", "a"]);
  });

  it("is the one retried when that save fails", async () => {
    const { state, schedule, flush } = start();
    schedule("a");
    await wait();
    schedule("ab");
    await answer(0, offline);
    expect(state.value).toBe("failed");
    const flushed = flush();
    await answer(1, "saved");
    expect(await flushed).toBe(true);
    await wait(10_000);
    expect(values()).toEqual(["a", "ab"]);
  });

  it("gets its own try when that save fails after its delay is over", async () => {
    const { state, schedule } = start();
    schedule("a");
    await wait();
    schedule("ab");
    await wait();
    await answer(0, offline);
    expect(values()).toEqual(["a", "ab"]);
    await answer(1, offline);
    expect(state.value).toBe("failed");
    await wait(10_000);
    expect(values()).toEqual(["a", "ab"]);
  });
});

describe("a conflict", () => {
  it("stops saving after a conflict", async () => {
    const { state, schedule } = start();
    schedule("a");
    await wait();
    await answer(0, "conflict");
    expect(state.value).toBe("conflict");
    schedule("ab");
    await wait(10_000);
    expect(state.value).toBe("conflict");
    expect(values()).toEqual(["a"]);
  });

  it.each([0, AUTOSAVE_DELAY_MS])("drops an edit made %i ms before it", async (ms) => {
    const { state, schedule } = start();
    schedule("a");
    await wait();
    schedule("ab");
    await wait(ms);
    await answer(0, "conflict");
    await wait(10_000);
    expect(values()).toEqual(["a"]);
    expect(state.value).toBe("conflict");
  });

  it("makes flush resolve false without a save", async () => {
    const { schedule, flush } = start();
    schedule("a");
    await wait();
    await answer(0, "conflict");
    schedule("ab");
    expect(await flush()).toBe(false);
    expect(values()).toEqual(["a"]);
  });
});

describe("flush", () => {
  it("flush saves at once and resolves true", async () => {
    const { state, schedule, flush } = start();
    schedule("a");
    const flushed = flush();
    expect(values()).toEqual(["a"]);
    await answer(0, "saved");
    expect(await flushed).toBe(true);
    expect(state.value).toBe("saved");
    await wait(10_000);
    expect(values()).toEqual(["a"]);
  });

  it("resolves true with nothing to save", async () => {
    expect(await start().flush()).toBe(true);
    expect(values()).toEqual([]);
  });

  it("resolves false when the save fails, and the next one retries", async () => {
    const { state, schedule, flush } = start();
    schedule("a");
    const first = flush();
    await answer(0, offline);
    expect(await first).toBe(false);

    const second = flush();
    expect(state.value).toBe("unsaved");
    await answer(1, "saved");
    expect(await second).toBe(true);
    expect(values()).toEqual(["a", "a"]);
  });

  it("waits for a running save, then saves the queued value", async () => {
    const { schedule, flush } = start();
    schedule("a");
    await wait();
    schedule("ab");
    const flushed = flush();
    expect(values()).toEqual(["a"]);
    await answer(0, "saved");
    expect(values()).toEqual(["a", "ab"]);
    await answer(1, "saved");
    expect(await flushed).toBe(true);
  });

  it("does not repeat a running save that has the latest value", async () => {
    const { schedule, flush } = start();
    schedule("a");
    await wait();
    const flushed = flush();
    await answer(0, "saved");
    expect(await flushed).toBe(true);
    expect(values()).toEqual(["a"]);
  });

  it("called twice at once causes one save", async () => {
    const { schedule, flush } = start();
    schedule("a");
    const both = Promise.all([flush(), flush()]);
    await answer(0, "saved");
    expect(await both).toEqual([true, true]);
    expect(values()).toEqual(["a"]);
  });

  it("saves an edit made while it runs, before it resolves", async () => {
    const { state, schedule, flush } = start();
    schedule("a");
    const flushed = flush();
    schedule("ab");
    await answer(0, "saved");
    expect(values()).toEqual(["a", "ab"]);
    await answer(1, "saved");
    expect(await flushed).toBe(true);
    expect(state.value).toBe("saved");
  });
});

describe("leaving the page", () => {
  it("warns on beforeunload while unsaved", async () => {
    const { schedule } = start();
    expect(asksBeforeLeaving()).toBe(false);
    schedule("a");
    expect(asksBeforeLeaving()).toBe(true);
    await wait();
    expect(asksBeforeLeaving()).toBe(true);
    await answer(0, "saved");
    expect(asksBeforeLeaving()).toBe(false);
  });

  it("still warns when only another autosave on the page is done", async () => {
    const first = start();
    const second = start();
    first.schedule("a");
    second.schedule("b");
    await wait();
    await answer(1, "saved");
    expect(asksBeforeLeaving()).toBe(true);
    await answer(0, "saved");
    expect(asksBeforeLeaving()).toBe(false);
  });

  it("warns after a failed save", async () => {
    const { schedule } = start();
    schedule("a");
    await wait();
    await answer(0, offline);
    expect(asksBeforeLeaving()).toBe(true);
  });

  // The edits are still only on this page, and "reload" is what the status tells the author to do.
  it("warns after a conflict", async () => {
    const { schedule } = start();
    schedule("a");
    await wait();
    await answer(0, "conflict");
    expect(asksBeforeLeaving()).toBe(true);
  });
});

describe("unmounting", () => {
  it("saves a waiting edit at once, and only once", async () => {
    const { schedule } = start();
    schedule("a");
    scope.stop();
    expect(values()).toEqual(["a"]);
    expect(vi.getTimerCount()).toBe(0);
    await answer(0, "saved");
    await wait(10_000);
    expect(values()).toEqual(["a"]);
  });

  it("saves the queued edit after the running save", async () => {
    const { schedule } = start();
    schedule("a");
    await wait();
    schedule("ab");
    scope.stop();
    await answer(0, "saved");
    expect(values()).toEqual(["a", "ab"]);
  });

  it("tries a failed save once more", async () => {
    const { schedule } = start();
    schedule("a");
    await wait();
    await answer(0, offline);
    scope.stop();
    expect(values()).toEqual(["a", "a"]);
    // A rejection that nobody handles would fail the run.
    await answer(1, offline);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("saves nothing when all is saved or in conflict", async () => {
    start();
    scope.stop();
    expect(values()).toEqual([]);

    scope = effectScope();
    const { schedule } = start();
    schedule("a");
    await wait();
    await answer(0, "conflict");
    scope.stop();
    expect(values()).toEqual(["a"]);
  });

  it("never asks before leaving again", async () => {
    const { schedule } = start();
    schedule("a");
    scope.stop();
    expect(asksBeforeLeaving()).toBe(false);
    await answer(0, offline);
    expect(asksBeforeLeaving()).toBe(false);
  });

  // For example the link of an upload that finishes late.
  it("saves a later edit without a timer", async () => {
    const { schedule } = start();
    scope.stop();
    schedule("a");
    expect(vi.getTimerCount()).toBe(0);
    expect(values()).toEqual(["a"]);
  });
});

describe("a pause", () => {
  it("starts no save, not even for an edit, a flush or the end of the page", async () => {
    const { state, schedule, flush, pause } = start();
    schedule("a");
    await pause();
    await wait(10_000);
    schedule("ab");
    await wait(10_000);
    expect(await flush()).toBe(false);
    scope.stop();
    await settle();
    expect(values()).toEqual([]);
    expect(state.value).toBe("unsaved");
  });

  it("ends the running save first, and starts none after it", async () => {
    const { schedule, pause } = start();
    schedule("a");
    await wait();
    schedule("ab");
    await wait();
    const paused = vi.fn();
    void pause().then(paused);
    await wait(10_000);
    expect(paused).not.toHaveBeenCalled();
    await answer(0, "saved");
    expect(paused).toHaveBeenCalledOnce();
    await wait(10_000);
    expect(values()).toEqual(["a"]);
  });

  it.each([offline, "conflict"] as const)("ends too when the running save ends with %s", async (outcome) => {
    const { schedule, pause } = start();
    schedule("a");
    await wait();
    const paused = pause();
    await answer(0, outcome);
    await expect(paused).resolves.toBeUndefined();
  });

  it("does not keep a flush waiting that runs already", async () => {
    const { schedule, flush, pause } = start();
    schedule("a");
    const flushed = flush();
    await settle();
    schedule("ab");
    void pause();
    await answer(0, "saved");
    expect(await flushed).toBe(false);
    expect(values()).toEqual(["a"]);
  });

  it("asks nothing when the page closes, until it is over", async () => {
    const { schedule, pause, resume } = start();
    schedule("a");
    expect(asksBeforeLeaving()).toBe(true);
    await pause();
    expect(asksBeforeLeaving()).toBe(false);
    resume();
    expect(asksBeforeLeaving()).toBe(true);
  });

  it("saves what was left after it, and works as before", async () => {
    const { state, schedule, pause, resume } = start();
    schedule("a");
    await pause();
    schedule("ab");
    resume();
    await wait();
    expect(values()).toEqual(["ab"]);
    await answer(0, "saved");
    expect(state.value).toBe("saved");
    schedule("abc");
    await wait();
    expect(values()).toEqual(["ab", "abc"]);
  });

  it("sends nothing after it when all is saved", async () => {
    const { schedule, pause, resume } = start();
    schedule("a");
    await wait();
    await answer(0, "saved");
    await pause();
    resume();
    await wait(10_000);
    expect(values()).toEqual(["a"]);
  });

  it("saves at once after it when the page is gone by then", async () => {
    const { schedule, pause, resume } = start();
    schedule("a");
    await pause();
    scope.stop();
    resume();
    await settle();
    expect(values()).toEqual(["a"]);
  });
});
