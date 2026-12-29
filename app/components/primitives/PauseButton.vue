<script setup lang="ts">
import { storeToRefs } from "pinia";
import { useMotionStore } from "~/stores/motion";

/** Stops and starts something that moves by itself. With reduced motion nothing does, so it is not there. */
defineProps<{ what: string }>();
const isPaused = defineModel<boolean>({ required: true });
const { reduced } = storeToRefs(useMotionStore());
</script>

<template>
  <button
    v-if="!reduced"
    type="button"
    class="font-mono text-xs min-h-[24px] px-2 text-[var(--text-dim)] hover:text-[var(--accent)] transition-colors"
    :aria-label="`${isPaused ? 'Play' : 'Pause'} the ${what}`"
    @click="isPaused = !isPaused"
  >{{ isPaused ? "play" : "pause" }}</button>
</template>
