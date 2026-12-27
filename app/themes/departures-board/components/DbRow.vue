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
