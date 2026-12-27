<script setup lang="ts">
import type { ProjectRef } from "~/utils/resumeDispatcher";

defineProps<{ project: ProjectRef }>();
</script>

<template>
  <div class="space-y-2">
    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <h3 class="text-[var(--text)] font-semibold">{{ project.title }}</h3>
      <span class="text-[var(--text-dim)] text-sm">{{ project.role }} · {{ project.year }}</span>
    </div>
    <div class="flex flex-wrap gap-1.5">
      <span
        v-for="item in project.stack"
        :key="item"
        class="inline-block px-2 py-0.5 rounded-full border border-[var(--line)] text-[var(--text)] text-xs"
      >{{ item }}</span>
    </div>
    <p class="text-[var(--text-muted)]">{{ project.summary }}</p>
    <NuxtLink :to="`/work/${project.slug}`" class="inline-block text-[var(--accent)] hover:underline">
      read case study →
    </NuxtLink>
  </div>
</template>
