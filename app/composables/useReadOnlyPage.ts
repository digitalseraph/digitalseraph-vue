import { onBeforeMount, onBeforeUnmount } from "vue";

// Enter and Space on a link or button, and a screen reader's own press, arrive as a click too.
// A link that is dropped would load in the page.
const ACTIONS = ["click", "auxclick", "submit", "dragstart", "dragover", "drop"] as const;

/**
 * Makes a page something to look at: no link, button, form or shortcut on it does anything. Scrolling, moving the
 * focus and selecting text still work, and the content stays readable for a screen reader, which `inert` would prevent.
 */
export function useReadOnlyPage(): void {
  function refuse(event: Event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    // Cancelling a dragover alone would say that a drop is welcome.
    const { dataTransfer } = event as DragEvent;
    if (event.type === "dragover" && dataTransfer) dataTransfer.dropEffect = "none";
  }
  // Keys keep what the browser does with them, such as scrolling. Only the page's own shortcuts miss them.
  const hide = (event: Event) => event.stopImmediatePropagation();

  // On the window and in the capture phase, before the page's own components mount: nothing hears an event earlier.
  onBeforeMount(() => {
    for (const type of ACTIONS) window.addEventListener(type, refuse, { capture: true });
    window.addEventListener("keydown", hide, { capture: true });
  });
  onBeforeUnmount(() => {
    for (const type of ACTIONS) window.removeEventListener(type, refuse, { capture: true });
    window.removeEventListener("keydown", hide, { capture: true });
  });
}
