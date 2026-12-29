<script setup lang="ts">
import type { AboutItem } from "#shared/types/content";

const { data: about, error } = await usePageData("about", () => fetchOrNull<AboutItem>("/api/content/about"));
throwIfLoadFailed(error);
const resume = useResume();

useSeoMeta({
  title: "About — digitalseraph",
  ogTitle: "About — digitalseraph",
  ogDescription: () => about.value?.summary,
  ogImage: "https://digitalseraph.com/og/site.svg",
  ogType: "website",
  twitterCard: "summary_large_image",
});
useHead({
  title: `About — digitalseraph`,
  script: [
    {
      type: "application/ld+json",
      innerHTML: () => JSON.stringify(personSchema(resume.value, portraitUrl(about.value?.portrait))),
    },
  ],
});
</script>

<template>
  <ThemedView name="about" :about="about" />
</template>
