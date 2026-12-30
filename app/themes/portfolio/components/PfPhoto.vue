<script setup lang="ts">
import { usePortrait } from "../usePortrait";

const portrait = usePortrait();
</script>

<template>
  <div class="pf-photo">
    <img v-if="portrait" :src="portrait.src" :alt="portrait.alt" width="800" height="1000" fetchpriority="high" decoding="async">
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
