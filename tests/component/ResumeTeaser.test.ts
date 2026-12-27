// @vitest-environment nuxt
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { nextTick } from "vue";
import ResumeTeaser from "~/components/landing/ResumeTeaser.vue";
import { useMotionStore } from "~/stores/motion";

// Capture the reveal observer so the test can scroll the teaser into view.
let reveal: (isIntersecting: boolean) => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IntersectionObserver", class {
    constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
      reveal = (isIntersecting) => cb([{ isIntersecting }]);
    }
    observe() {}
    disconnect() {}
  });
});

afterEach(() => {
  useMotionStore().reduced = false;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const terminal = (w: Awaited<ReturnType<typeof mountSuspended>>) => w.text();

describe("ResumeTeaser reduced motion", () => {
  it("shows one complete scene and never changes it", async () => {
    useMotionStore().reduced = true;
    const wrapper = await mountSuspended(ResumeTeaser);
    reveal(true);
    await nextTick();
    const first = terminal(wrapper);
    expect(first).toContain("grep Vue");
    expect(first).toContain("Led the Vue 3 migration");

    await vi.advanceTimersByTimeAsync(60_000);
    expect(terminal(wrapper)).toBe(first);
  });

  it("stops looping when reduced motion turns on after mount", async () => {
    const wrapper = await mountSuspended(ResumeTeaser);
    reveal(true);
    await nextTick();
    await vi.advanceTimersByTimeAsync(5000);

    useMotionStore().reduced = true;
    await nextTick();
    const frozen = terminal(wrapper);
    expect(frozen).toContain("grep Vue");
    expect(frozen).toContain("skills/Languages");

    await vi.advanceTimersByTimeAsync(60_000);
    expect(terminal(wrapper)).toBe(frozen);
  });
});
