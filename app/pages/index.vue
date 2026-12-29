<script setup lang="ts">
// Two of the three home views show it. Loaded whatever the theme is, so that a switch asks for nothing;
// not awaited, because the default view does not need it.
void useAboutSummary();

useSeoMeta({
  title: "David Miller — digitalseraph.com",
  description: "Engineer, builder, and occasional writer. Selected work, writing, and contact.",
  ogTitle: "David Miller — digitalseraph.com",
  ogDescription: "Senior Full-Stack Engineer · 10+ years · Cox Communications. Selected work, writing, and an interactive résumé terminal.",
  ogImage: "https://digitalseraph.com/og/site.svg",
  ogType: "website",
  twitterCard: "summary_large_image",
});
</script>

<template>
  <ThemedView name="home" />
</template>
