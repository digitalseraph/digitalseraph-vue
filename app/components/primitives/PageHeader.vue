<script setup lang="ts">
/** The command and the title at the top of a page. */
defineProps<{ command: string; title: string }>();
</script>

<template>
  <header class="mb-10">
    <div class="font-mono text-mono text-[var(--accent)] mb-2 tracking-[0.2em] uppercase">$ {{ command }}</div>
    <h1 class="text-display-l font-display font-semibold tracking-[-0.03em]">{{ title }}</h1>
  </header>
</template>
