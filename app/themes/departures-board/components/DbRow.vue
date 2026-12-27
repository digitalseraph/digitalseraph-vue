<script setup lang="ts">
export interface DbCell {
  label: string;
  value: string;
}

defineProps<{
  to: string;
  title: string;
  /** Up to three cells. The first sits left of the title, like a board's time column; the rest follow it. */
  cells: DbCell[];
  headingLevel: "h2" | "h3";
}>();
</script>

<template>
  <NuxtLink :to="to" class="m-row db-row" :class="`db-row--${cells.length}`">
    <component :is="headingLevel" class="m-row__title db-row__title">{{ title }}</component>
    <span v-for="cell in cells" :key="cell.label" class="db-row__cell">
      <span class="sr-only">{{ cell.label }}: </span>{{ cell.value }}
    </span>
  </NuxtLink>
</template>

<style>
/* One timetable row. The title comes first in the DOM (it names the link), the first cell is placed
   left of it. Columns come from a class per cell count, the same class the list's label row uses, so
   rows and labels share fixed tracks. Integer lines, never calc(): a rejected calc() falls back silently. */
:root[data-theme-name="departures-board"] .db-row--1 {
  grid-template-columns: 7.5rem minmax(0, 1fr);
}
:root[data-theme-name="departures-board"] .db-row--2 {
  grid-template-columns: 7.5rem minmax(0, 1fr) minmax(0, 16rem);
}
:root[data-theme-name="departures-board"] .db-row--3 {
  grid-template-columns: 7.5rem minmax(0, 1fr) minmax(0, 12rem) minmax(0, 12rem);
}

:root[data-theme-name="departures-board"] .db-row {
  display: grid;
  column-gap: 2rem;
  align-items: baseline;
  padding: 1.25rem 0.75rem 1.25rem 1.25rem;
  /* Reaches past the content edges so the amber edge sits outside the text; the text stays on the edges. */
  margin-inline: -1.25rem -0.75rem;
}
:root[data-theme-name="departures-board"] .db-rows > li {
  border-bottom: 1px solid var(--db-line);
}
:root[data-theme-name="departures-board"] .db-row > * {
  grid-row: 1;
}
:root[data-theme-name="departures-board"] .db-row__title {
  grid-column: 2;
  margin: 0;
  color: var(--db-ink);
  font-family: var(--font-mono);
  font-size: clamp(0.9375rem, 1.6vw, 1.125rem);
  font-weight: 500;
  line-height: 1.35;
  text-transform: uppercase;
}
:root[data-theme-name="departures-board"] .db-row__cell {
  color: var(--db-muted);
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
}
:root[data-theme-name="departures-board"] .db-row__cell:nth-child(2) {
  grid-column: 1;
  color: var(--db-ink);
}
:root[data-theme-name="departures-board"] .db-row__cell:nth-child(3) {
  grid-column: 3;
}
:root[data-theme-name="departures-board"] .db-row__cell:nth-child(4) {
  grid-column: 4;
}
:root[data-theme-name="departures-board"] .db-row:focus-visible {
  outline-offset: -2px;
}

/* The column labels above a list: once, hidden from assistive tech (each cell speaks its own label). */
:root[data-theme-name="departures-board"] .db-cols {
  display: grid;
  column-gap: 2rem;
  padding-bottom: 0.75rem;
  color: var(--db-muted);
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

/* Narrow: the title on its own line, the cells in a line under it; the label row would not line up, so it goes. */
@media (max-width: 767px) {
  :root[data-theme-name="departures-board"] .db-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem 1.25rem;
  }
  :root[data-theme-name="departures-board"] .db-row__title {
    flex-basis: 100%;
  }
  :root[data-theme-name="departures-board"] .db-cols {
    display: none;
  }
}
</style>
