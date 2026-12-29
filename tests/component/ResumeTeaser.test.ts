// @vitest-environment nuxt
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { nextTick } from "vue";
import ResumeTeaser from "~/components/landing/ResumeTeaser.vue";
import { useMotionStore } from "~/stores/motion";

// Capture every reveal observer (the section and its label have one too), so the test can scroll all of it into view.
let observers: ((isIntersecting: boolean) => void)[] = [];
const reveal = (isIntersecting: boolean) => observers.forEach((tell) => tell(isIntersecting));

beforeEach(() => {
  vi.useFakeTimers();
  observers = [];
  vi.stubGlobal("IntersectionObserver", class {
    constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
      observers.push((isIntersecting) => cb([{ isIntersecting }]));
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

  it("stops where it is when paused, and goes on after that", async () => {
    const wrapper = await mountSuspended(ResumeTeaser);
    reveal(true);
    await nextTick();
    await vi.advanceTimersByTimeAsync(1000);
    await wrapper.get('button[aria-label="Pause the resume demo"]').trigger("click");
    const frozen = wrapper.get(".resume-demo").text();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(wrapper.get(".resume-demo").text()).toBe(frozen);
    // Scrolling away and back does not start it either.
    reveal(false);
    await nextTick();
    reveal(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(wrapper.get(".resume-demo").text()).toBe(frozen);

    await wrapper.get('button[aria-label="Play the resume demo"]').trigger("click");
    await vi.advanceTimersByTimeAsync(5000);
    expect(wrapper.get(".resume-demo").text()).not.toBe(frozen);
  });
});
