<script setup lang="ts">
import PageHeader from "~/components/primitives/PageHeader.vue";
import ProjectCard from "~/components/primitives/ProjectCard.vue";
import { stemToSlug } from "~/utils/slug";
import type { WorkItem } from "#shared/types/content";

defineProps<{ projects: WorkItem[] }>();
</script>

<template>
  <section class="max-w-[1280px] mx-auto px-6 md:px-8 py-24">
    <PageHeader command="ls work/" title="work" />
    <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
      <ProjectCard
        v-for="p in projects"
        :key="p.id"
        :slug="stemToSlug(p.stem)"
        :title="p.title"
        :year="p.year"
        :role="p.role"
        :summary="p.summary"
        :stack="p.stack"
        :cover="p.cover"
        heading-level="h2"
      />
    </div>
  </section>
</template>
