<script setup lang="ts">
// Every home view shows it. Held here too, so that the data is there whatever the theme is.
void useAboutSummary();

const profile = useProfile();
const facts = computed(() => [profile.value?.title, "10+ years", profile.value?.company].filter(Boolean).join(" · "));

usePageSeo({
  title: "David Miller — digitalseraph.com",
  isFullTitle: true,
  description: "Engineer, builder, and occasional writer. Selected work, writing, and contact.",
  social: () => `${facts.value}. Selected work, writing, and an interactive résumé terminal.`,
});
</script>

<template>
  <ThemedView name="home" />
</template>
