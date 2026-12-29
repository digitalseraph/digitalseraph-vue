import { onBeforeUnmount, onMounted } from "vue";

/** Keeps the browser from leaving the page for a file that is dropped where nothing takes it. */
export function useFileDropGuard(): void {
  function refuse(event: DragEvent) {
    if (event.defaultPrevented || !event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "none";
  }
  onMounted(() => {
    window.addEventListener("dragover", refuse);
    window.addEventListener("drop", refuse);
  });
  onBeforeUnmount(() => {
    window.removeEventListener("dragover", refuse);
    window.removeEventListener("drop", refuse);
  });
}
