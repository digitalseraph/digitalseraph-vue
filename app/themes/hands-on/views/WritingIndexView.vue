<script setup lang="ts">
import HwMark from "../components/HwMark.vue";
import HwRow from "../components/HwRow.vue";
import { stemToSlug } from "~/utils/slug";
import { fmtPostDate } from "~/utils/postDate";
import type { PostItem } from "#shared/types/content";

const props = defineProps<{ posts: PostItem[] }>();

// Posts arrive newest first, so the year groups keep that order.
const postsByYear = computed(() => {
  const out = new Map<string, PostItem[]>();
  for (const p of props.posts) {
    const year = p.date.slice(0, 4);
    out.set(year, [...(out.get(year) ?? []), p]);
  }
  return [...out.entries()];
});
</script>

<template>
  <section class="hw-page" aria-labelledby="writing-title">
    <div class="hw-wrap">
      <div class="hw-top">
        <h1 id="writing-title" class="hw-page__title">Writing</h1>
        <HwMark page="writingIndex" />
      </div>
      <p v-if="!postsByYear.length" class="hw-page__empty">No posts yet.</p>
      <div v-for="[year, yearPosts] in postsByYear" :key="year" class="hw-year">
        <h2 class="hw-year__title">{{ year }}</h2>
        <ul class="hw-rows" role="list">
          <li v-for="p in yearPosts" :key="p.id">
            <HwRow :to="`/writing/${stemToSlug(p.stem)}`" :title="p.title" :text="p.excerpt" :meta="[fmtPostDate(p.date)]" heading-level="h3" />
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style>
.hw-shell .hw-year + .hw-year {
  margin-top: clamp(2.5rem, 5vw, 4rem);
}
.hw-shell .hw-year__title {
  margin: 0 0 1rem;
  color: var(--accent);
  font-size: var(--hw-step-3);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  line-height: 1;
}
.hw-shell .hw-page__empty {
  margin: 0;
  color: var(--hw-muted);
  font-size: var(--hw-step-1);
}
</style>
