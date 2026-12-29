<script setup lang="ts">
/** The command above a section's title. */
withDefaults(defineProps<{ command: string; color?: "accent" | "dim" }>(), { color: "accent" });
</script>

<template>
  <div
    class="font-mono text-mono mb-2 tracking-[0.2em] uppercase"
    :class="color === 'accent' ? 'text-[var(--accent)]' : 'text-[var(--text-dim)]'"
  >$ {{ command }}</div>
</template>
