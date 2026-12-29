import { nextTick, onBeforeUnmount, onMounted, watch, type WatchSource } from "vue";

/** A rounding of the browser's, not a scroll. */
const TOLERANCE_PX = 2;

/**
 * Keeps the page on the heading of its hash when what stands above it arrives late: `isThere` turns true. A page that
 * the author has scrolled meanwhile stays where it is.
 */
export function useHashPosition(isThere: WatchSource<boolean>): void {
  const route = useRoute();
  let isAway = false;

  const heading = () => document.getElementById(route.hash.slice(1));

  /** Whether the page is where its hash takes it, which on a short page is its end. */
  function isAtHeading(): boolean {
    const top = heading()?.getBoundingClientRect().top;
    if (top === undefined) return false;
    const { scrollHeight, clientHeight } = document.documentElement;
    const margin = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const isAtEnd = window.scrollY >= scrollHeight - clientHeight - TOLERANCE_PX;
    return Math.abs(top - margin) <= TOLERANCE_PX || (isAtEnd && top > margin);
  }

  const onScroll = () => {
    isAway = !isAtHeading();
  };
  onMounted(() => window.addEventListener("scroll", onScroll, { passive: true }));
  onBeforeUnmount(() => window.removeEventListener("scroll", onScroll));
  // The router scrolls to a new hash itself.
  watch(() => route.hash, () => {
    isAway = false;
  });

  // Runs before the page changes, so the change itself does not count as a scroll.
  watch(isThere, async (isThereNow) => {
    if (!isThereNow || isAway) return;
    await nextTick();
    heading()?.scrollIntoView();
  });
}
