import { describe, it, expect, afterEach, vi } from "vitest";

// init() keeps a module-level "already listening" flag, so each test loads a
// fresh copy of the store module (and the pinia it registers with).
async function freshMotionStore() {
  vi.resetModules();
  const { setActivePinia, createPinia } = await import("pinia");
  const { useMotionStore } = await import("~/stores/motion");
  setActivePinia(createPinia());
  return useMotionStore();
}

describe("motion store", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("detects reduced-motion preference", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("reduce"),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const motion = await freshMotionStore();
    motion.init();
    expect(motion.reduced).toBe(true);
  });

  it("defaults to not reduced when query unmatched", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const motion = await freshMotionStore();
    motion.init();
    expect(motion.reduced).toBe(false);
  });

  it("motion init registers one listener when called twice", async () => {
    const addEventListener = vi.fn();
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener,
      removeEventListener: () => {},
    }));
    const motion = await freshMotionStore();
    motion.init();
    motion.init();
    expect(addEventListener).toHaveBeenCalledTimes(1);
  });
});
