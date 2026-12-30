<script setup lang="ts">
defineProps<{
  to: string;
  title: string;
  /** Each entry is its own cell; never joined into one string. */
  meta: string[];
  text?: string;
  headingLevel: "h2" | "h3";
}>();
</script>

<template>
  <NuxtLink :to="to" class="hw-row">
    <component :is="headingLevel" class="hw-row__title">{{ title }}</component>
    <span class="hw-row__meta">
      <span v-for="(cell, i) in meta" :key="i">{{ cell }}</span>
    </span>
    <span v-if="text" class="hw-row__text">{{ text }}</span>
  </NuxtLink>
</template>

<style>
.hw-shell .hw-rows {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 21rem), 1fr));
  gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.hw-shell .hw-rows > li {
  display: grid;
}
.hw-shell .hw-row {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1.5rem;
  border-radius: var(--hw-radius);
  background: var(--hw-surface);
  color: var(--hw-ink);
  text-decoration: none;
  transition: transform var(--m-card-in) var(--ease), background-color var(--m-out) var(--ease), color var(--m-out) var(--ease);
}
.hw-shell .hw-row__title {
  margin: 0;
  font-size: var(--hw-step-3);
  font-weight: var(--hw-title-weight);
  letter-spacing: -0.035em;
  line-height: 1.05;
}
.hw-shell .hw-row__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0 1rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.hw-shell .hw-row__text {
  color: var(--hw-muted);
  line-height: 1.45;
  text-wrap: pretty;
}
@media (hover: hover) and (pointer: fine) {
  .hw-shell .hw-row:hover {
    background: var(--hw-ink);
    color: var(--hw-ground);
  }
  .hw-shell .hw-row:hover .hw-row__text {
    color: inherit;
  }
  @media (prefers-reduced-motion: no-preference) {
    .hw-shell .hw-row:hover {
      transform: translateY(-3px);
    }
  }
}
@media (prefers-reduced-motion: reduce) {
  .hw-shell .hw-row {
    transition: none;
  }
}
</style>
