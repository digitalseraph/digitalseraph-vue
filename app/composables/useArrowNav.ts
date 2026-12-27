import { onMounted, onBeforeUnmount } from "vue";

export function useArrowNav(handlers: { prev?: () => void; next?: () => void }) {
  function onKey(e: KeyboardEvent) {
    // Leave browser/OS shortcuts (Cmd+K, Alt+Left) and already-handled keys alone
    if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    // Don't steal keys when the user is typing in an input/textarea/contenteditable, or in a dialog
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable ||
        target.closest?.("[role=dialog]"))
    )
      return;

    if (e.key === "j" || e.key === "ArrowRight") {
      if (handlers.next) {
        e.preventDefault();
        handlers.next();
      }
    } else if (e.key === "k" || e.key === "ArrowLeft") {
      if (handlers.prev) {
        e.preventDefault();
        handlers.prev();
      }
    }
  }
  onMounted(() => window.addEventListener("keydown", onKey));
  onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
}
