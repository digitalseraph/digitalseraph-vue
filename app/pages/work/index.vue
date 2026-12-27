<script setup lang="ts">
const { data: projects } = await useAsyncData("all-work", () =>
  queryCollection("work").order("year", "DESC").all()
);

useSeoMeta({
  title: "Work — digitalseraph",
  ogTitle: "Work — digitalseraph",
  ogDescription: "Selected production work — platforms, migrations, and in-house builds replacing expensive SaaS.",
  ogImage: "https://digitalseraph.com/og/site.svg",
  ogType: "website",
  twitterCard: "summary_large_image",
});
</script>

<template>
  <ThemedView name="workIndex" :projects="projects ?? []" />
</template>
