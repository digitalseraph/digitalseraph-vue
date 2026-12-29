<script setup lang="ts">
import type { WorkItem } from "#shared/types/content";

const route = useRoute();
const slug = route.params.slug as string;

const { data: project, error } = await usePageData(`work-${slug}`, () =>
  fetchOrNull<WorkItem>(`/api/content/work/${encodeURIComponent(slug)}`)
);
// A failed read is its own error, never "not found".
throwIfLoadFailed(error);
if (!project.value) {
  throw createError({ statusCode: 404, statusMessage: "Project not found", fatal: true });
}

usePageSeo({
  title: () => project.value?.title ?? "Work",
  description: () => project.value?.summary ?? "",
  image: () => project.value?.cover,
  type: "article",
});
</script>

<template>
  <ThemedView v-if="project" name="workDetail" :project="project" />
</template>
