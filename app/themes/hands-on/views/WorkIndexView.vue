<script setup lang="ts">
import HwMark from "../components/HwMark.vue";
import HwRow from "../components/HwRow.vue";
import { stemToSlug } from "~/utils/slug";
import type { WorkItem } from "#shared/types/content";

defineProps<{ projects: WorkItem[] }>();
</script>

<template>
  <section class="hw-page" aria-labelledby="work-title">
    <div class="hw-wrap">
      <div class="hw-top">
        <h1 id="work-title" class="hw-page__title">Work</h1>
        <HwMark page="workIndex" />
      </div>
      <ul class="hw-rows" role="list">
        <li v-for="p in projects" :key="p.id">
          <HwRow :to="`/work/${stemToSlug(p.stem)}`" :title="p.title" :text="p.summary" :meta="[String(p.year), p.role]" heading-level="h2" />
        </li>
      </ul>
    </div>
  </section>
</template>
