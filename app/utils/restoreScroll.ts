export const SCROLL_RESTORE_FRAMES = 30;
const VISITOR_INPUT = ["wheel", "touchstart", "keydown"] as const;

/**
 * Puts the page back at `y` after a layout swap briefly clamped scrollY to 0.
 * Stops once scrollY matches, after SCROLL_RESTORE_FRAMES frames, or on visitor input, so it never fights the visitor.
 */
export function restoreScroll(y: number) {
  if (y <= 0 || typeof requestAnimationFrame === "undefined") return;
  let frames = 0;
  let done = false;

  function stop() {
    done = true;
    for (const type of VISITOR_INPUT) window.removeEventListener(type, stop);
  }
  function step() {
    if (done) return;
    window.scrollTo(0, y);
    if (Math.abs(window.scrollY - y) <= 1 || ++frames >= SCROLL_RESTORE_FRAMES) stop();
    else requestAnimationFrame(step);
  }

  for (const type of VISITOR_INPUT) window.addEventListener(type, stop, { passive: true });
  requestAnimationFrame(step);
}
