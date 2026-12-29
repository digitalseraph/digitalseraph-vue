<script setup lang="ts">
import SectionReveal from "~/components/primitives/SectionReveal.vue";
import ProjectCard from "~/components/primitives/ProjectCard.vue";
import SectionKicker from "~/components/primitives/SectionKicker.vue";
import { useFeaturedWork } from "~/composables/useHomeContent";
import { stemToSlug } from "~/utils/slug";

const projects = await useFeaturedWork();
</script>

<template>
  <SectionReveal class="max-w-[1280px] mx-auto px-6 md:px-8 py-20">
    <div class="flex items-baseline justify-between mb-10">
      <div>
        <SectionKicker command="ls work/ --featured" />
        <h2 class="text-display-l font-display font-semibold tracking-[-0.03em]">selected work</h2>
      </div>
      <NuxtLink to="/work" class="font-mono text-mono text-[var(--text-muted)] hover:text-[var(--accent)]">view all →</NuxtLink>
    </div>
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
