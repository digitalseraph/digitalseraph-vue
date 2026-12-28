<script setup lang="ts">
// Held by the shell, not only by the views that use them, so every prerendered payload carries
// this data whatever the site default theme is, and a theme swap keeps it: the swap remounts
// the layout and the page, and Nuxt drops async data no mounted component uses. Otherwise the
// incoming theme queries it in the browser, which downloads the SQLite engine.
useContentIndex();
useResume();
</script>

<template>
  <ThemedView name="layout">
    <NuxtPage />
  </ThemedView>
</template>
