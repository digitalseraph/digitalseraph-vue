<script setup lang="ts">
defineProps<{
  to: string;
  title: string;
  /** Each entry is its own cell; never joined into one string. */
  meta: string[];
  headingLevel: "h2" | "h3";
}>();
</script>

<template>
  <NuxtLink :to="to" class="m-row lt-row" :class="`lt-row--${meta.length}`">
    <component :is="headingLevel" class="m-row__title lt-row__title">{{ title }}</component>
    <span v-for="(cell, i) in meta" :key="i" class="lt-row__cell">{{ cell }}</span>
  </NuxtLink>
</template>

<style>
/* A row of a `.lt-rows` list (up to four meta cells). On wide screens the rows share the list's
   columns (subgrid), so meta cells line up down the list. Each row gets a lt-row--N class
   (N = its meta cells) and its title spans every track left of them, so the cells always end on the
   right edge. Integer lines, not calc(): a rejected calc() would drop to auto and misalign silently. */
:root[data-theme-name="living-type"] .lt-rows {
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(4, auto);
  column-gap: 2.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
  border-bottom: 1px solid var(--lt-line);
}
:root[data-theme-name="living-type"] .lt-rows > li {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  border-top: 1px solid var(--lt-line);
}
:root[data-theme-name="living-type"] .lt-row {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: baseline;
  padding: 1.5rem 0.75rem 1.5rem 1.25rem;
  /* Reaches past the content edges so the hover edge sits outside the text; the text stays on the edges. */
  margin-inline: -1.25rem -0.75rem;
}
:root[data-theme-name="living-type"] .lt-row__title {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--lt-ink);
  font-size: var(--lt-step-3);
  font-weight: 700;
  font-variation-settings: "opsz" 48;
  letter-spacing: -0.025em;
  line-height: 1.15;
}
:root[data-theme-name="living-type"] .lt-row--1 .lt-row__title {
  grid-column: 1 / -2;
}
:root[data-theme-name="living-type"] .lt-row--2 .lt-row__title {
  grid-column: 1 / -3;
}
:root[data-theme-name="living-type"] .lt-row__cell {
  color: var(--lt-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
:root[data-theme-name="living-type"] .lt-row__cell:last-child {
  text-align: right;
}
:root[data-theme-name="living-type"] .lt-row:focus-visible {
  outline-offset: -2px;
}

/* Narrow: the title on its own line, the cells in a row under it. */
@media (max-width: 767px) {
  :root[data-theme-name="living-type"] .lt-rows,
  :root[data-theme-name="living-type"] .lt-rows > li {
    display: block;
  }
  :root[data-theme-name="living-type"] .lt-row {
    display: flex;
    flex-wrap: wrap;
    column-gap: 1.25rem;
    row-gap: 0.375rem;
  }
  :root[data-theme-name="living-type"] .lt-row__title {
    flex-basis: 100%;
  }
  :root[data-theme-name="living-type"] .lt-row__cell {
    white-space: normal;
  }
}
</style>
