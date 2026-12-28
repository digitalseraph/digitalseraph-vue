<script setup lang="ts">
import type { WorkItem } from "#shared/types/content";

const route = useRoute();
const slug = route.params.slug as string;

const { data: project, error } = await useAsyncData(`work-${slug}`, () =>
  fetchOrNull<WorkItem>(`/api/content/work/${encodeURIComponent(slug)}`)
);
// A failed read is its own error, never "not found".
throwIfLoadFailed(error);
if (!project.value) {
  throw createError({ statusCode: 404, statusMessage: "Project not found", fatal: true });
}

useSeoMeta({
  title: () => project.value ? `${project.value.title} — digitalseraph` : "digitalseraph",
  description: () => project.value?.summary ?? "",
  ogTitle: () => project.value ? `${project.value.title} — digitalseraph` : "digitalseraph",
  ogDescription: () => project.value?.summary ?? "",
  ogImage: () => project.value?.cover ? `https://digitalseraph.com${project.value.cover}` : "https://digitalseraph.com/og/site.svg",
  ogType: "article",
  twitterCard: "summary_large_image",
});
</script>

<template>
  <ThemedView v-if="project" name="workDetail" :project="project" />
</template>
