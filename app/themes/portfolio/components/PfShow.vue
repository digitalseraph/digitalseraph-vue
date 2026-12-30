<script setup lang="ts">
import PfDrawing from "./PfDrawing.vue";
import { showcaseOf } from "../showcase";

const props = defineProps<{ slug: string; stack: readonly string[] }>();
const showcase = computed(() => showcaseOf(props.slug));
</script>

<template>
  <div v-if="showcase || stack.length" class="pf-show">
    <PfDrawing v-if="showcase" :drawing="showcase.drawing" :alt="showcase.alt" />
    <!-- A project without a drawing shows what it is made of. -->
    <ul v-else class="pf-show__stack" role="list" aria-label="Built with">
      <li v-for="name in stack.slice(0, 8)" :key="name">{{ name }}</li>
    </ul>
  </div>
</template>

<style>
.pf-show {
  display: grid;
  align-content: center;
  min-width: 0;
  padding: clamp(1rem, 2.4vw, 2rem);
  border-radius: calc(var(--hw-radius) * 1.5);
  background: var(--pf-soft);
}
.pf-show__stack {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.pf-show__stack li {
  padding: 0.5rem 0.875rem;
  border-radius: var(--hw-radius);
  background: var(--pf-card);
  color: var(--hw-ink);
  font-weight: 600;
}
</style>
