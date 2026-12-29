<script setup lang="ts">
import SectionKicker from "./SectionKicker.vue";

/** The command, the title and the way onwards at the top of a home page section. */
defineProps<{ command: string; title: string; to: string; linkText: string }>();
</script>

<template>
  <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 mb-10">
    <div>
      <SectionKicker :command="command" />
      <h2 class="text-display-l font-display font-semibold tracking-[-0.03em]">{{ title }}</h2>
    </div>
    <NuxtLink :to="to" class="inline-flex items-center min-h-[44px] whitespace-nowrap font-mono text-mono text-[var(--text-muted)] hover:text-[var(--accent)]">{{ linkText }} →</NuxtLink>
  </div>
</template>
