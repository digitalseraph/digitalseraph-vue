<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";

/** An address to write to, with a button beside it that copies it. */
const props = defineProps<{ address: string }>();
const status = ref("");
let timer: ReturnType<typeof setTimeout> | undefined;

async function copy() {
  try {
    await navigator.clipboard.writeText(props.address);
    status.value = "copied";
  } catch {
    // Blocked, or no clipboard: the address is there to select.
    status.value = "copy failed";
  }
  clearTimeout(timer);
  timer = setTimeout(() => { status.value = ""; }, 1400);
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <span class="relative inline-flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
    <a :href="`mailto:${address}`" class="text-[var(--text)] underline underline-offset-4 decoration-[var(--text-dim)] hover:text-[var(--accent)] hover:decoration-[var(--accent)] transition-colors">{{ address }}</a>
    <button
      type="button"
      class="min-h-[24px] px-2 rounded-sm border border-[var(--line)] text-mono text-[var(--text-muted)] hover:text-[var(--accent)] hover:border-[var(--accent)] transition-colors"
      :aria-label="`Copy ${address}`"
      @click="copy"
    >copy</button>
    <!-- Always there, so that a screen reader announces it. -->
    <span role="status" class="absolute left-0 top-full pt-0.5 whitespace-nowrap text-[var(--accent)] text-xs">{{ status }}</span>
  </span>
</template>
