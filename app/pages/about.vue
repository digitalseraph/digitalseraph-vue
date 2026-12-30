<script setup lang="ts">
import type { AboutItem } from "#shared/types/content";

const { data: about, error } = await usePageData("about", () => fetchOrNull<AboutItem>("/api/content/about"));
throwIfLoadFailed(error);
const resume = useResume();

usePageSeo({ title: () => about.value?.title ?? "About", description: () => about.value?.summary ?? "About David Miller." });
useHead({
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
