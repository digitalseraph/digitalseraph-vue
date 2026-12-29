import { onBeforeMount, onBeforeUnmount } from "vue";

/** Ctrl+S, or Cmd+S on a Mac, saves here and does not open the browser's own dialog, wherever the focus is. */
export function useSaveShortcut(save: () => void): void {
  function onKeydown(event: KeyboardEvent) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "s") return;
    event.preventDefault();
    if (!event.repeat) save();
  }
  onBeforeMount(() => window.addEventListener("keydown", onKeydown, { capture: true }));
  onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown, { capture: true }));
}
