<script setup lang="ts">
import type { WorkItem } from "#shared/types/content";

const { data: projects, error } = await usePageData("all-work", () => fetchContent<WorkItem[]>("/api/content/work"));
throwIfLoadFailed(error);

usePageSeo({
  title: "Work",
  description: "Selected production work — platforms, migrations, and in-house builds replacing expensive SaaS.",
});
</script>

<template>
  <ThemedView name="workIndex" :projects="projects ?? []" />
</template>
