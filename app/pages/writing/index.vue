<script setup lang="ts">
import type { PostItem } from "#shared/types/content";

const { data: posts, error } = await useAsyncData("all-writing", () => fetchContent<PostItem[]>("/api/content/writing"));
throwIfLoadFailed(error);

useSeoMeta({
  title: "Writing — digitalseraph",
  description: "Occasional notes on engineering, systems, and shipping.",
  ogTitle: "Writing — digitalseraph",
  ogDescription: "Occasional notes on engineering, systems, and shipping.",
  ogImage: "https://digitalseraph.com/og/writing.svg",
  ogType: "website",
  twitterCard: "summary_large_image",
});

useHead({
  link: [
    { rel: "alternate", type: "application/rss+xml", title: "digitalseraph writing", href: "/feed.xml" },
  ],
});
</script>

<template>
  <ThemedView name="writingIndex" :posts="posts ?? []" />
</template>
