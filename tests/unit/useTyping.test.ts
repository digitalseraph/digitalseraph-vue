import { describe, it, expect, vi } from "vitest";
import { ref, effectScope } from "vue";
import { useTyping } from "~/composables/useTyping";

describe("useTyping", () => {
  it("renders text progressively when started", async () => {
    vi.useFakeTimers();
    const { displayed, start } = useTyping({ text: "hi", speed: 50 });
    expect(displayed.value).toBe("");
    start();
    vi.advanceTimersByTime(50);
    expect(displayed.value).toBe("h");
    vi.advanceTimersByTime(50);
    expect(displayed.value).toBe("hi");
    vi.useRealTimers();
  });

  it("renders full text instantly when reduced motion is set", () => {
    const reduced = ref(true);
    const { displayed, start } = useTyping({ text: "hello", speed: 50, reduced });
    start();
    expect(displayed.value).toBe("hello");
  });

  it("finishes at once when reduced flips to true mid-typing", () => {
    vi.useFakeTimers();
    const reduced = ref(false);
    const { displayed, done, start } = useTyping({ text: "hello", speed: 50, reduced });
    start();
    vi.advanceTimersByTime(100);
    expect(displayed.value).toBe("he");
    reduced.value = true;
    expect(displayed.value).toBe("hello");
    expect(done.value).toBe(true);
    vi.useRealTimers();
  });

  it("stop() halts typing mid-stream and displayed freezes at current index", () => {
    vi.useFakeTimers();
    const { displayed, start, stop } = useTyping({ text: "hello", speed: 50 });
    start();
    vi.advanceTimersByTime(150);
    expect(displayed.value).toBe("hel");
    stop();
    vi.advanceTimersByTime(200);
    expect(displayed.value).toBe("hel");
    vi.useRealTimers();
  });

  it("reset() clears displayed and resets done flag", () => {
    vi.useFakeTimers();
    const { displayed, done, start, reset } = useTyping({ text: "hi", speed: 50 });
    start();
    vi.advanceTimersByTime(200);
    expect(displayed.value).toBe("hi");
    expect(done.value).toBe(true);
    reset();
    expect(displayed.value).toBe("");
    expect(done.value).toBe(false);
    vi.useRealTimers();
  });

  it("done flag flips true when typing completes", () => {
    vi.useFakeTimers();
    const { done, start } = useTyping({ text: "hi", speed: 50 });
    expect(done.value).toBe(false);
    start();
    vi.advanceTimersByTime(200);
    expect(done.value).toBe(true);
    vi.useRealTimers();
  });

  it("stops when its effect scope is disposed", () => {
    vi.useFakeTimers();
    const scope = effectScope();
    const t = scope.run(() => useTyping({ text: "hello", speed: 50 }))!;
    t.start();
    vi.advanceTimersByTime(100);
    scope.stop();
    const before = t.displayed.value;
    vi.advanceTimersByTime(500);
    expect(t.displayed.value).toBe(before);
    vi.useRealTimers();
  });
});
