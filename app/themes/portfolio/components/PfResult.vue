<script setup lang="ts">
import { showcaseOf } from "../showcase";

const props = defineProps<{ slug: string }>();
const showcase = computed(() => showcaseOf(props.slug));
</script>

<template>
  <p v-if="showcase" class="pf-result"><strong>{{ showcase.result }}</strong> {{ showcase.detail }}</p>
</template>

<style>
.pf-result {
  margin: 0;
  color: var(--hw-ink);
  font-size: 1.125rem;
  line-height: 1.35;
  text-wrap: balance;
}
.pf-result strong {
  color: var(--accent);
  font-weight: 750;
}
</style>
