<script setup lang="ts">
import DbBoard from "../components/DbBoard.vue";
import DbRow from "../components/DbRow.vue";
import { stemToSlug } from "~/utils/slug";
import type { WorkCollectionItem } from "@nuxt/content";

defineProps<{ projects: WorkCollectionItem[] }>();
</script>

<template>
  <section class="db-page">
    <div class="db-wrap">
      <div class="db-page__title">
        <DbBoard :rows="[{ text: 'Work', as: 'h1', size: 'title' }]" :enter="false" />
      </div>
      <div class="db-cols db-row--2" aria-hidden="true">
        <span>Year</span><span>Project</span><span>Role</span>
      </div>
      <ul class="db-rows" role="list">
        <li v-for="p in projects" :key="p.id">
          <DbRow
            :to="`/work/${stemToSlug(p.stem)}`"
            :title="p.title"
            :cells="[
              { label: 'Year', value: String(p.year) },
              { label: 'Role', value: p.role },
            ]"
            heading-level="h2"
          />
        </li>
      </ul>
    </div>
  </section>
</template>
