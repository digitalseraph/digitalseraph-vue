<script setup lang="ts">
import { computed } from "vue";
import type { WritingCollectionItem } from "@nuxt/content";
import PostCard from "~/components/primitives/PostCard.vue";
import { stemToSlug } from "~/utils/slug";

const props = defineProps<{ posts: WritingCollectionItem[] }>();

const postsByYear = computed(() => {
  const out = new Map<string, WritingCollectionItem[]>();
  for (const p of props.posts) {
    const year = p.date.slice(0, 4);
    if (!out.has(year)) out.set(year, []);
    out.get(year)!.push(p);
  }
  return Array.from(out.entries()); // [['2026', [...]], ['2025', [...]]]
});
</script>

<template>
  <section class="max-w-2xl mx-auto px-8 py-24">
    <div class="font-mono text-mono text-[var(--accent)] mb-2 tracking-[0.2em] uppercase">$ ls writing/</div>
    <h1 class="text-display-l font-display font-semibold tracking-[-0.03em] mb-10">writing</h1>

    <p v-if="!postsByYear.length" class="text-[var(--text-muted)]">No posts yet.</p>

    <div v-for="[year, yearPosts] in postsByYear" :key="year" class="mb-12">
      <div class="font-mono text-mono text-[var(--text-dim)] tracking-[0.2em] uppercase mb-2">
        ~/writing/{{ year }}/
      </div>
      <div>
        <PostCard
          v-for="p in yearPosts"
          :key="p.id"
          :slug="stemToSlug(p.stem)"
          :title="p.title"
          :date="p.date"
          :excerpt="p.excerpt"
          :tags="p.tags"
          heading-level="h2"
        />
      </div>
    </div>
  </section>
</template>
