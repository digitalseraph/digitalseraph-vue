<script setup lang="ts">
import { useId } from "vue";

const props = defineProps<{
  /** The item's name inside a sentence: "bullet 3". */
  name: string;
  index: number;
  count: number;
}>();
const emit = defineEmits<{ move: [to: number]; remove: []; dragstart: [event: DragEvent]; dragend: [] }>();

const hintId = useId();
const STEPS: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };

function onKeydown(event: KeyboardEvent) {
  const step = STEPS[event.key];
  if (!step) return;
  event.preventDefault();
  emit("move", props.index + step);
}
</script>

<template>
  <div class="admin-tools">
    <!-- Not a button element: Firefox does not start a drag from one. -->
    <span
      class="admin-tools__button admin-tools__handle"
      role="button"
      tabindex="0"
      draggable="true"
      data-handle
      :aria-label="`Reorder ${name}`"
      :aria-describedby="hintId"
      @keydown="onKeydown"
      @dragstart="emit('dragstart', $event)"
      @dragend="emit('dragend')"
    >
      <svg viewBox="0 0 8 14" width="8" height="14" fill="currentColor" aria-hidden="true">
        <path d="M0 0h2v2H0zm6 0h2v2H6zM0 6h2v2H0zm6 0h2v2H6zM0 12h2v2H0zm6 0h2v2H6z" />
      </svg>
      <span :id="hintId" hidden>Drag, or press the up and down arrow keys.</span>
    </span>
    <button
      type="button"
      class="admin-tools__button"
      :aria-label="`Move ${name} up`"
      :disabled="index === 0"
      @click="emit('move', index - 1)"
    >
      <span aria-hidden="true">↑</span>
    </button>
    <button
      type="button"
      class="admin-tools__button"
      :aria-label="`Move ${name} down`"
      :disabled="index === count - 1"
      @click="emit('move', index + 1)"
    >
      <span aria-hidden="true">↓</span>
    </button>
    <button
      type="button"
      class="admin-tools__button admin-tools__button--remove"
      :aria-label="`Remove ${name}`"
      @click="emit('remove')"
    >
      <span aria-hidden="true">×</span>
    </button>
  </div>
</template>
