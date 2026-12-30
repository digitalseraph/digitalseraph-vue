<script setup lang="ts">
import type { Career } from "../useCareer";

const props = defineProps<{ career: Career }>();
const { picked } = props.career;
</script>

<template>
  <div class="pf-picked" aria-live="polite">
    <div v-if="picked" :key="picked.id" class="pf-swap">
      <h3 class="pf-h3">{{ picked.company }}</h3>
      <p class="pf-picked__role">{{ picked.role }}, {{ picked.years }}</p>
      <p class="pf-text">{{ picked.bullets[0] }}</p>
    </div>
  </div>
</template>

<style>
.pf-picked__role {
  margin: 0.15rem 0 0.5rem;
  color: var(--hw-muted);
}
.pf-picked .pf-text {
  color: var(--hw-ink);
}
</style>
