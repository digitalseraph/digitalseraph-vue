<script setup lang="ts">
import type { PostItem } from "#shared/types/content";

const { data: posts, error } = await usePageData("all-writing", () => fetchContent<PostItem[]>("/api/content/writing"));
throwIfLoadFailed(error);

usePageSeo({
  title: "Writing",
  description: "Occasional notes on engineering, systems, and shipping.",
  image: "/og/writing.svg",
});

</script>

<template>
  <ThemedView name="writingIndex" :posts="posts ?? []" />
</template>
