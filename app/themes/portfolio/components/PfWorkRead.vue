<script setup lang="ts">
import PfResult from "./PfResult.vue";
import PfShow from "./PfShow.vue";
import type { ProjectRef } from "~/utils/resumeDispatcher";

withDefaults(defineProps<{ projects: ProjectRef[]; headingLevel?: "h2" | "h3" }>(), { headingLevel: "h3" });
</script>

<template>
  <ul class="pf-read" role="list">
    <li v-for="p in projects" :key="p.slug">
      <div class="pf-read__text">
        <component :is="headingLevel" class="pf-read__title"><NuxtLink :to="`/work/${p.slug}`" class="m-link">{{ p.title }}</NuxtLink></component>
        <p class="pf-read__meta">{{ p.role }}, {{ p.year }}</p>
        <PfResult :slug="p.slug" />
        <p class="pf-text">{{ p.summary }}</p>
        <p class="pf-read__stack">{{ p.stack.join(", ") }}</p>
        <NuxtLink :to="`/work/${p.slug}`" class="m-link pf-more" :aria-label="`Read the case study: ${p.title}`">Read the case study</NuxtLink>
      </div>
      <PfShow :slug="p.slug" :stack="p.stack" />
    </li>
  </ul>
</template>

<style>
.pf-read {
  margin: 0;
  padding: 0;
  list-style: none;
}
.pf-read > li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 26rem);
  gap: 1.25rem clamp(1.5rem, 4vw, 3.5rem);
  align-items: start;
  padding: clamp(1.5rem, 3vw, 2.25rem) 0;
  border-top: 1px solid var(--pf-rule);
}
.pf-read__text {
  display: grid;
  gap: 0.6rem;
  justify-items: start;
  max-width: 42rem;
}
.pf-read__title {
  margin: 0;
  color: var(--hw-ink);
  font-family: var(--pf-head);
  font-size: 1.625rem;
  font-weight: var(--hw-title-weight);
  letter-spacing: -0.02em;
  line-height: 1.2;
}
.pf-read__meta,
.pf-read__stack {
  margin: 0;
  color: var(--hw-muted);
}
.pf-read__stack {
  font-size: 0.9375rem;
}
@media (max-width: 899px) {
  .pf-read > li {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
