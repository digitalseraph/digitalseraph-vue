import { computed, ref } from "vue";

/** A type of its own, so a text field an item is dragged over does not offer to take it as text. */
const DRAG_TYPE = "application/x-list-item";

/** Native drag and drop within one list. Drags that start elsewhere, also in a nested list, are left alone. */
export function useDragReorder(move: (from: number, to: number) => void) {
  const from = ref<number | null>(null);
  const over = ref<number | null>(null);

  function start(event: DragEvent, index: number) {
    from.value = index;
    event.dataTransfer?.setData(DRAG_TYPE, "");
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
  }

  function dragOver(event: DragEvent, index: number) {
    if (from.value === null) return;
    event.preventDefault();
    over.value = index;
  }

  function drop(event: DragEvent, index: number) {
    if (from.value === null) return;
    event.preventDefault();
    move(from.value, index);
    end();
  }

  function end() {
    from.value = null;
    over.value = null;
  }

  /** The item a drop would land on, and the side of it where the dragged one ends up. */
  const target = computed(() => {
    if (from.value === null || over.value === null || from.value === over.value) return null;
    return { index: over.value, side: over.value < from.value ? ("before" as const) : ("after" as const) };
  });

  return { from, target, start, dragOver, drop, end };
}
