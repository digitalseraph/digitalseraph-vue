<script setup lang="ts">
import LtRow from "../components/LtRow.vue";
import { stemToSlug } from "~/utils/slug";
import type { WorkCollectionItem } from "@nuxt/content";

defineProps<{ projects: WorkCollectionItem[] }>();
</script>

<template>
  <section class="lt-page" aria-labelledby="work-title">
    <div class="lt-wrap">
      <h1 id="work-title" class="lt-page__title">Work</h1>
      <ul class="lt-rows" role="list">
        <li v-for="p in projects" :key="p.id">
          <LtRow :to="`/work/${stemToSlug(p.stem)}`" :title="p.title" :meta="[String(p.year), p.role]" heading-level="h2" />
        </li>
      </ul>
    </div>
  </section>
</template>
