<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";

const props = defineProps<{ value: string }>();
const status = ref("");
let timer: ReturnType<typeof setTimeout> | undefined;

async function copy() {
  try {
    await navigator.clipboard.writeText(props.value);
    status.value = "copied";
  } catch {
    // Blocked, or no clipboard: the text is there to select.
    status.value = "copy failed";
  }
  clearTimeout(timer);
  timer = setTimeout(() => { status.value = ""; }, 1400);
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <span class="relative inline-flex">
    <button
      type="button"
      class="font-mono inline-flex items-center gap-2 underline decoration-dotted underline-offset-4 decoration-[var(--text-dim)] hover:decoration-[var(--accent)] hover:text-[var(--accent)] transition-colors"
      :aria-label="`Copy ${value}`"
      @click="copy"
    >{{ value }}</button>
    <!-- Beside the button and always there, so that a screen reader announces it. -->
    <span role="status" class="absolute left-full top-1/2 -translate-y-1/2 pl-2 whitespace-nowrap text-[var(--accent)] text-xs">{{ status }}</span>
  </span>
</template>
