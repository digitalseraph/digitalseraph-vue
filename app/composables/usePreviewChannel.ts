import { onBeforeUnmount, onMounted } from "vue";
import type { PreviewMessage } from "#shared/types/admin";

/**
 * The line between the editor and the page it frames, the same on both ends. Takes messages only from `peer` on this
 * origin, since any page can send one, and returns the way to send to it.
 */
export function usePreviewChannel(
  peer: () => Window | null | undefined,
  onMessage: (message: PreviewMessage) => void,
): (message: PreviewMessage) => void {
  function receive(event: MessageEvent<PreviewMessage>) {
    const source = peer();
    if (!source || event.source !== source || event.origin !== window.location.origin) return;
    if (typeof event.data !== "object" || event.data === null) return;
    onMessage(event.data);
  }
  onMounted(() => window.addEventListener("message", receive));
  onBeforeUnmount(() => window.removeEventListener("message", receive));

  // A plain copy, because postMessage throws on a Vue proxy. All of it came from JSON, so nothing is lost.
  return (message) => peer()?.postMessage(JSON.parse(JSON.stringify(message)), window.location.origin);
}
