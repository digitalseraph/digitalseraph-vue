<script setup lang="ts">
import { useIsAdmin } from "~/composables/useIsAdmin";

// The admin has its own shell, outside the themes, and reads none of the public data below. Decided
// once per page load: links between the admin and the public site are full page loads.
const isAdmin = useIsAdmin();

// Held by the shell, not only by the views that use them, so every server-rendered payload carries
// this data whatever the site default theme is, and a theme swap keeps it: the swap remounts
// the layout and the page, and Nuxt drops async data no mounted component uses. Otherwise the
// incoming theme fetches it again from the content API. The site settings are also read by the
// theme plugin; holding them here keeps them alive for the board after a swap.
if (!isAdmin) {
  useContentIndex();
  useResume();
  useSiteSettings();
}
</script>

<template>
  <NuxtPage v-if="isAdmin" />
  <ThemedView v-else name="layout">
    <NuxtPage />
  </ThemedView>
  <ThemeNotice v-if="!isAdmin" />
</template>
