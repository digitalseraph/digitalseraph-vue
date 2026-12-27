<script setup lang="ts">
import DbBoard from "../components/DbBoard.vue";
import DbRow from "../components/DbRow.vue";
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
  <section class="db-page">
    <div class="db-wrap">
      <div class="db-page__title">
        <DbBoard :rows="[{ text: 'Writing', as: 'h1', size: 'title' }]" :enter="false" />
      </div>
      <p v-if="!postsByYear.length" class="db-page__empty">No posts yet.</p>
      <template v-else>
        <div v-for="[year, yearPosts] in postsByYear" :key="year" class="db-year-group">
          <h2 class="db-year">{{ year }}</h2>
          <div class="db-cols db-row--1" aria-hidden="true">
            <span>Date</span><span>Post</span>
          </div>
          <ul class="db-rows" role="list">
            <li v-for="p in yearPosts" :key="p.id">
              <DbRow
                :to="`/writing/${stemToSlug(p.stem)}`"
                :title="p.title"
                :cells="[{ label: 'Date', value: fmtPostDate(p.date) }]"
                heading-level="h3"
              />
            </li>
          </ul>
        </div>
      </template>
    </div>
  </section>
</template>
