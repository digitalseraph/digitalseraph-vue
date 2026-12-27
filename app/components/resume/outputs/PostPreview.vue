<script setup lang="ts">
import type { ResumePostRef } from "~/utils/resumeDispatcher";

defineProps<{ post: ResumePostRef }>();
</script>

<template>
  <div class="space-y-2">
    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <h3 class="text-[var(--text)] font-semibold">{{ post.title }}</h3>
      <span class="text-[var(--text-dim)] text-sm">{{ post.date }}</span>
    </div>
    <div v-if="post.tags.length" class="flex flex-wrap gap-1.5">
      <span
        v-for="tag in post.tags"
        :key="tag"
        class="inline-block px-2 py-0.5 rounded-full border border-[var(--line)] text-[var(--text)] text-xs"
      >{{ tag }}</span>
    </div>
    <p class="text-[var(--text-muted)]">{{ post.excerpt }}</p>
    <NuxtLink :to="`/writing/${post.slug}`" class="inline-block text-[var(--accent)] hover:underline">
      read post →
    </NuxtLink>
  </div>
</template>
