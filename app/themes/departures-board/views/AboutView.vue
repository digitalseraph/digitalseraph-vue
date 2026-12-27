<script setup lang="ts">
import type { AboutCollectionItem } from "@nuxt/content";
import DbBoard from "../components/DbBoard.vue";

defineProps<{ about?: AboutCollectionItem | null }>();
</script>

<template>
  <section class="db-page">
    <div class="db-wrap">
      <div class="db-page__title">
        <DbBoard :rows="[{ text: 'About', as: 'h1', size: 'title' }]" :enter="false" />
      </div>
      <div class="prose db-article__body db-about__body">
        <ContentRenderer v-if="about" :value="about" />
      </div>
    </div>
  </section>
</template>
