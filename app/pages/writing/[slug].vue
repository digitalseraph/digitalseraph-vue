<script setup lang="ts">
import type { PostItem } from "#shared/types/content";

const route = useRoute();
const slug = route.params.slug as string;

const { data: post, error } = await useAsyncData(`post-${slug}`, () =>
  fetchOrNull<PostItem>(`/api/content/writing/${encodeURIComponent(slug)}`)
);
// A failed read is its own error, never "not found".
throwIfLoadFailed(error);
if (!post.value) {
  throw createError({ statusCode: 404, statusMessage: "Post not found", fatal: true });
}

useHead(() => ({
  title: post.value ? `${post.value.title} — digitalseraph` : "digitalseraph",
  script: post.value
    ? [
        {
          type: "application/ld+json",
          innerHTML: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: post.value.title,
            datePublished: post.value.date,
            dateModified: post.value.date,
            description: post.value.excerpt,
            author: {
              "@type": "Person",
              name: "David Miller",
              url: "https://digitalseraph.com",
            },
            publisher: {
              "@type": "Person",
              name: "David Miller",
              url: "https://digitalseraph.com",
            },
            mainEntityOfPage: `https://digitalseraph.com/writing/${(route.params as { slug: string }).slug}`,
            keywords: (post.value.tags ?? []).join(", "),
          }),
        },
      ]
    : [],
}));

useSeoMeta({
  title: () => post.value ? `${post.value.title} — digitalseraph` : "digitalseraph",
  description: () => post.value?.excerpt ?? "",
  ogTitle: () => post.value ? `${post.value.title} — digitalseraph` : "digitalseraph",
  ogDescription: () => post.value?.excerpt ?? "",
  ogImage: "https://digitalseraph.com/og/writing.svg",
  ogType: "article",
  twitterCard: "summary_large_image",
});
</script>

<template>
  <ThemedView v-if="post" name="post" :post="post" />
</template>
