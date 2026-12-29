<script setup lang="ts">
import SectionReveal from "~/components/primitives/SectionReveal.vue";
import ProjectCard from "~/components/primitives/ProjectCard.vue";
import SectionHeader from "~/components/primitives/SectionHeader.vue";
import { useFeaturedWork } from "~/composables/useHomeContent";
import { stemToSlug } from "~/utils/slug";

const projects = await useFeaturedWork();
</script>

<template>
  <SectionReveal class="max-w-[1280px] mx-auto px-6 md:px-8 py-20">
    <SectionHeader command="ls work/ --featured" title="selected work" to="/work" link-text="view all" />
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
      />
    </div>
  </SectionReveal>
</template>
