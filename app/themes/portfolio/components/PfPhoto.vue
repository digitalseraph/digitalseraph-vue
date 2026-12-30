<script setup lang="ts">
import { useAboutPortrait } from "~/composables/useAboutSummary";

/** `isLazy` for a photo that some screens hide. */
defineProps<{ isLazy?: boolean }>();
const { portrait, isLoading } = useAboutPortrait();
</script>

<template>
  <div v-if="portrait || isLoading" class="pf-photo">
    <img v-if="portrait" :src="portrait.src" :alt="portrait.alt" width="800" height="1000" :loading="isLazy ? 'lazy' : undefined" :fetchpriority="isLazy ? undefined : 'high'" decoding="async">
  </div>
</template>

<style>
.pf-photo {
  overflow: hidden;
  background: var(--pf-soft);
}
.pf-photo img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 8%;
}
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .pf-photo img {
    transition: transform 300ms var(--ease);
  }
  .pf-photo:hover img {
    transform: scale(1.015);
  }
}
</style>
