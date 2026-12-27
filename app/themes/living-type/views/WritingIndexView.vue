<script setup lang="ts">
import LtRow from "../components/LtRow.vue";
import { stemToSlug } from "~/utils/slug";
import { fmtPostDate } from "~/utils/postDate";
import type { WritingCollectionItem } from "@nuxt/content";

const props = defineProps<{ posts: WritingCollectionItem[] }>();

// Posts arrive newest first, so the year groups keep that order.
const postsByYear = computed(() => {
  const out = new Map<string, WritingCollectionItem[]>();
  for (const p of props.posts) {
    const year = p.date.slice(0, 4);
    out.set(year, [...(out.get(year) ?? []), p]);
  }
  return [...out.entries()];
});
</script>

<template>
  <section class="lt-page" aria-labelledby="writing-title">
    <div class="lt-wrap">
      <h1 id="writing-title" class="lt-page__title">Writing</h1>
      <p v-if="!postsByYear.length" class="lt-page__empty">No posts yet.</p>
      <div v-for="[year, yearPosts] in postsByYear" :key="year" class="lt-year">
        <h2 class="lt-year__title">{{ year }}</h2>
        <ul class="lt-rows" role="list">
          <li v-for="p in yearPosts" :key="p.id">
            <LtRow :to="`/writing/${stemToSlug(p.stem)}`" :title="p.title" :meta="[fmtPostDate(p.date)]" heading-level="h3" />
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style>
:root[data-theme-name="living-type"] .lt-year + .lt-year {
  margin-top: clamp(2.5rem, 5vw, 4rem);
}
:root[data-theme-name="living-type"] .lt-year__title {
  margin: 0 0 1rem;
  color: var(--accent);
  font-size: var(--lt-step-3);
  font-weight: 700;
  font-variation-settings: "opsz" 48;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  line-height: 1;
}
:root[data-theme-name="living-type"] .lt-page__empty {
  margin: 0;
  color: var(--lt-muted);
  font-size: var(--lt-step-1);
}
</style>
