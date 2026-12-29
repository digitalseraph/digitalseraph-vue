// @vitest-environment nuxt
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref, type EffectScope, type Ref } from "vue";
import type { Issue } from "#shared/types/admin";
import type { MinimarkBody } from "#shared/types/content";
import { PREVIEW_DELAY_MS, useDraftPreview } from "~/composables/useDraftPreview";

type Result = MinimarkBody | { ok: false; issues: Issue[] };
type Call = { md: string; resolve: (result: Result) => void; reject: (error: Error) => void };

let scope: EffectScope;
let bodyMd: Ref<string>;
/** Every call of the renderer, in order. A test answers each one itself. */
let calls: Call[];

const rendered = (text: string): MinimarkBody => ({ type: "minimark", value: [["p", {}, text]] });
const start = (opts?: { delayMs?: number }) =>
  scope.run(() =>
    useDraftPreview(bodyMd, (md) => new Promise<Result>((resolve, reject) => calls.push({ md, resolve, reject })), opts),
  )!;
const sent = () => calls.map(({ md }) => md);
const wait = (ms = PREVIEW_DELAY_MS) => vi.advanceTimersByTimeAsync(ms);
async function type(text: string) {
  bodyMd.value = text;
  await nextTick();
}
async function answer(index: number, result: Result | Error) {
  if (result instanceof Error) calls[index]!.reject(result);
  else calls[index]!.resolve(result);
  await wait(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  scope = effectScope();
  bodyMd = ref("start");
  calls = [];
});
afterEach(() => {
  scope.stop();
  vi.useRealTimers();
});

describe("useDraftPreview", () => {
  it("renders 300 ms after the last change", async () => {
    const { body } = start();
    await type("a");
    await wait(299);
    await type("ab");
    await wait(299);
    expect(sent()).toEqual([]);
    await wait(1);
    expect(sent()).toEqual(["ab"]);
    await answer(0, rendered("ab"));
    expect(body.value).toEqual(rendered("ab"));
  });

  it("renders the loaded text without an edit", async () => {
    start();
    await wait();
    expect(sent()).toEqual(["start"]);
  });

  it("takes another delay", async () => {
    start({ delayMs: 50 });
    await wait(50);
    expect(sent()).toEqual(["start"]);
  });

  it("drops a stale response", async () => {
    const { body } = start();
    await wait();
    await type("new");
    await wait();
    await answer(1, rendered("new"));
    await answer(0, rendered("start"));
    expect(body.value).toEqual(rendered("new"));
  });

  it("drops the answer for a text that has changed since, and a stale failure too", async () => {
    const { body, error } = start();
    await wait();
    await type("new");
    await answer(0, rendered("start"));
    expect(body.value).toBeNull();
    await wait();
    await type("newer");
    await answer(1, new Error("offline"));
    expect(error.value).toBeNull();
  });

  it("keeps the last body on failure and sets error", async () => {
    const { body, error } = start();
    await wait();
    await answer(0, rendered("start"));
    await type("a");
    await wait();
    await answer(1, new Error("secret detail"));
    expect(body.value).toEqual(rendered("start"));
    expect(error.value).toBe("The preview could not be updated. It tries again when you change the text.");
  });

  it("shows the first issue of a refused text, until a text renders", async () => {
    const { body, error } = start();
    await wait();
    const issues = ["Too deep", "Second"].map((message) => ({ path: ["bodyMd"], message }));
    await answer(0, { ok: false, issues });
    expect(body.value).toBeNull();
    expect(error.value).toBe("Too deep");
    await type("a");
    await wait();
    expect(error.value).toBe("Too deep");
    await answer(1, rendered("a"));
    expect(error.value).toBeNull();
    expect(body.value).toEqual(rendered("a"));
  });

  it("still says something when a refusal has no issue", async () => {
    const { error } = start();
    await wait();
    await answer(0, { ok: false, issues: [] });
    expect(error.value).toMatch(/could not be updated/);
  });

  it("asks for nothing once its owner is gone", async () => {
    start();
    scope.stop();
    await wait();
    expect(sent()).toEqual([]);
  });

  it("ignores an answer that comes after its owner is gone", async () => {
    const { body } = start();
    await wait();
    scope.stop();
    await answer(0, rendered("start"));
    expect(body.value).toBeNull();
  });
});
