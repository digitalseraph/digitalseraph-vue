import { onScopeDispose, watch } from "vue";

/** The browser asks before it closes or reloads the page, for as long as `isNeeded`. */
export function useUnloadQuestion(isNeeded: () => boolean): void {
  // One listener per call, so none removes another's.
  const askBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();
  const stopAsking = () => window.removeEventListener("beforeunload", askBeforeLeaving);
  watch(
    isNeeded,
    (isNeededNow) => {
      if (isNeededNow) window.addEventListener("beforeunload", askBeforeLeaving);
      else stopAsking();
    },
    { flush: "sync" },
  );
  onScopeDispose(stopAsking);
}
