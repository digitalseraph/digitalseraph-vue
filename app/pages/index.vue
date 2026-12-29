<script setup lang="ts">
// Every home view shows it. Held here too, so that the data is there whatever the theme is.
void useAboutSummary();

const profile = useProfile();
const facts = computed(() => [profile.value?.title, "10+ years", profile.value?.company].filter(Boolean).join(" · "));

useSeoMeta({
  title: "David Miller — digitalseraph.com",
  description: "Engineer, builder, and occasional writer. Selected work, writing, and contact.",
  ogTitle: "David Miller — digitalseraph.com",
  ogDescription: () => `${facts.value}. Selected work, writing, and an interactive résumé terminal.`,
  ogImage: "https://digitalseraph.com/og/site.svg",
  ogType: "website",
  twitterCard: "summary_large_image",
});
</script>

<template>
  <ThemedView name="home" />
</template>
