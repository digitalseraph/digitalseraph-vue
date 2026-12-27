import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { restoreScroll, SCROLL_RESTORE_FRAMES } from "~/utils/restoreScroll";

let frames: FrameRequestCallback[];
let scrollY: number;
const scrollTo = vi.fn();

/** Runs the queued frame, if any. */
const tick = () => frames.shift()?.(0);

beforeEach(() => {
  frames = [];
  scrollY = 0;
  scrollTo.mockReset();
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
  vi.spyOn(window, "scrollY", "get").mockImplementation(() => scrollY);
  vi.spyOn(window, "scrollTo").mockImplementation(scrollTo as never);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("restoreScroll", () => {
  it("does nothing at the top of the page", () => {
    restoreScroll(0);
    expect(frames).toHaveLength(0);
  });

  it("re-scrolls each frame until scrollY matches, then stops", () => {
    restoreScroll(600);
    tick();
    tick();
    expect(scrollTo).toHaveBeenCalledTimes(2);
    scrollY = 600; // the layout has grown tall enough
    tick();
    expect(scrollTo).toHaveBeenCalledTimes(3);
    expect(frames).toHaveLength(0);
  });

  it("gives up after the frame limit when the page never gets tall enough", () => {
    restoreScroll(600);
    for (let i = 0; i < SCROLL_RESTORE_FRAMES + 5; i++) tick();
    expect(scrollTo).toHaveBeenCalledTimes(SCROLL_RESTORE_FRAMES);
    expect(frames).toHaveLength(0);
  });

  it.each(["wheel", "touchstart", "keydown"])("stops on visitor %s input", (type) => {
    restoreScroll(600);
    tick();
    expect(scrollTo).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event(type));
    tick(); // the queued frame must not scroll again
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(0);
  });

  it("removes its input listeners when it ends", () => {
    const remove = vi.spyOn(window, "removeEventListener");
    restoreScroll(600);
    scrollY = 600;
    tick();
    expect(remove.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(["wheel", "touchstart", "keydown"]));
  });
});
