<script setup lang="ts">
import type { WorkItem } from "#shared/types/content";

const { data: projects, error } = await useAsyncData("all-work", () => fetchContent<WorkItem[]>("/api/content/work"));
throwIfLoadFailed(error);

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
