<script setup lang="ts">
import type { AboutItem } from "#shared/types/content";

const { data: about, error } = await useAsyncData("about", () => fetchOrNull<AboutItem>("/api/content/about"));
throwIfLoadFailed(error);
useSeoMeta({
  title: "About — digitalseraph",
  ogTitle: "About — digitalseraph",
  ogDescription: "Senior Full-Stack Engineer with 10+ years across healthcare, fintech, e-commerce, and media. HIPAA-certified.",
  ogImage: "https://digitalseraph.com/og/site.svg",
  ogType: "website",
  twitterCard: "summary_large_image",
});
useHead({
  title: `About — digitalseraph`,
  script: [
    {
      type: "application/ld+json",
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Person",
        name: "David Miller",
        url: "https://digitalseraph.com",
        image: portraitUrl(about.value?.portrait),
        jobTitle: "Senior Software Engineer III",
        worksFor: {
          "@type": "Organization",
          name: "Cox Communications",
        },
        address: {
          "@type": "PostalAddress",
          addressLocality: "Marietta",
          addressRegion: "GA",
          addressCountry: "US",
        },
        email: "mailto:hello@digitalseraph.com",
        sameAs: [
          "https://github.com/digitalseraph",
          "https://www.linkedin.com/in/davidthedeveloper",
        ],
        knowsAbout: [
          "Vue.js", "TypeScript", "PHP", "Laravel",
          "AWS", "Kubernetes", "Docker", "Node.js", "React",
        ],
      }),
    },
  ],
});
</script>

<template>
  <ThemedView name="about" :about="about" />
</template>
