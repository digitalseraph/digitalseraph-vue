<script setup lang="ts">
import { ref } from "vue";
import TheNavBar from "~/components/layout/TheNavBar.vue";
import TheFooter from "~/components/layout/TheFooter.vue";
import TheCommandPalette from "~/components/layout/TheCommandPalette.vue";
import ScrollRail from "~/components/layout/ScrollRail.vue";
import { useCommandKey } from "~/composables/useKeyboard";

const paletteOpen = ref(false);
useCommandKey(() => { paletteOpen.value = !paletteOpen.value; });
</script>

<template>
  <a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-[var(--canvas-raised)] focus:text-[var(--accent)] focus:px-3 focus:py-2 focus:rounded">
    skip to content
  </a>
  <TheNavBar @toggle-palette="paletteOpen = !paletteOpen" />
  <ScrollRail />
  <main id="main" class="pt-12">
    <slot />
  </main>
  <TheFooter />
  <TheCommandPalette :open="paletteOpen" @close="paletteOpen = false" />
</template>
