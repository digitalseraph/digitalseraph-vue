<script setup lang="ts">
import SectionReveal from "~/components/primitives/SectionReveal.vue";
import PostCard from "~/components/primitives/PostCard.vue";
import SectionHeader from "~/components/primitives/SectionHeader.vue";
import { useRecentPosts } from "~/composables/useHomeContent";
import { stemToSlug } from "~/utils/slug";

const posts = await useRecentPosts();
</script>

<template>
  <SectionReveal v-if="posts.length" class="max-w-[1280px] mx-auto px-6 md:px-8 py-20">
    <SectionHeader command="ls writing/" title="recent writing" to="/writing" link-text="all posts" />
    <div>
      <PostCard
        v-for="p in posts"
        :key="p.id"
        :slug="stemToSlug(p.stem)"
        :title="p.title"
        :date="p.date"
        :excerpt="p.excerpt"
      />
    </div>
  </SectionReveal>
</template>
