<script setup lang="ts">
import type { Career } from "../useCareer";

const props = defineProps<{ career: Career }>();
const { jobs, technologies, technology, matches, filter } = props.career;
const news = computed(() =>
  technology.value
    ? `${technology.value}: ${matches.value.length} of ${jobs.value.length} jobs, marked in the timeline.`
    : "Pick a technology to see the jobs where I used it.",
);
</script>

<template>
  <div>
    <div class="pf-chips" role="group" aria-label="Technologies">
      <button v-for="name in technologies" :key="name" type="button" :aria-pressed="technology === name" @click="filter(name)">{{ name }}</button>
    </div>
    <p class="pf-news" role="status">{{ news }}<span v-if="technology" class="sr-only"> {{ matches.map((j) => j.company).join(", ") }}</span></p>
  </div>
</template>

<style>
.pf-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.pf-chips button {
  min-height: 44px;
  padding: 0 0.9rem;
  border: 0;
  border-radius: var(--hw-radius);
  background: var(--pf-soft);
  color: var(--hw-ink);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition: background-color var(--m-out) var(--ease), color var(--m-out) var(--ease), transform var(--m-out) var(--ease);
}
.pf-chips [aria-pressed="true"] {
  background: var(--accent);
  color: var(--on-accent);
}
.pf-news {
  min-height: 1.5em;
  margin: 0.6rem 0 1.25rem;
  color: var(--hw-muted);
}
@media (hover: hover) and (pointer: fine) {
  .pf-chips button:not([aria-pressed="true"]):hover {
    background: var(--pf-fill);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .pf-chips button:active {
    transform: scale(0.95);
  }
}
</style>
