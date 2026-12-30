<script setup lang="ts">
import PfWorkRead from "../components/PfWorkRead.vue";
import { stemToSlug } from "~/utils/slug";
import type { WorkItem } from "#shared/types/content";

const props = defineProps<{ projects: WorkItem[] }>();
const refs = computed(() => props.projects.map(({ stem, title, year, role, stack, summary }) => ({ slug: stemToSlug(stem), title, year, role, stack, summary })));
</script>

<template>
  <section class="hw-page" aria-labelledby="work-title">
    <div class="hw-wrap">
      <div class="hw-top"><h1 id="work-title" class="hw-page__title">Work</h1></div>
      <PfWorkRead :projects="refs" heading-level="h2" />
    </div>
  </section>
</template>
