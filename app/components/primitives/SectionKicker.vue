<script setup lang="ts">
/** The command above a section's title. */
defineProps<{ command: string }>();
</script>

<template>
  <div class="font-mono text-mono text-[var(--accent)] mb-2 tracking-[0.2em] uppercase">$ {{ command }}</div>
</template>
