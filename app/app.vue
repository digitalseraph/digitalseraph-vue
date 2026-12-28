<script setup lang="ts">
// Held by the shell, not only by the views that use them, so every server-rendered payload carries
// this data whatever the site default theme is, and a theme swap keeps it: the swap remounts
// the layout and the page, and Nuxt drops async data no mounted component uses. Otherwise the
// incoming theme fetches it again from the content API. The site settings are also read by the
// theme plugin; holding them here keeps them alive for the board after a swap.
useContentIndex();
useResume();
useSiteSettings();
</script>

<template>
  <ThemedView name="layout">
    <NuxtPage />
  </ThemedView>
</template>
