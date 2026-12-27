<script setup lang="ts">
import type { AboutCollectionItem } from "@nuxt/content";

defineProps<{ about?: AboutCollectionItem | null }>();
</script>

<template>
  <section class="lt-page" aria-labelledby="about-title">
    <div class="lt-wrap">
      <h1 id="about-title" class="lt-page__title">About</h1>
      <div class="prose lt-about__body">
        <ContentRenderer v-if="about" :value="about" />
      </div>
    </div>
  </section>
</template>

<style>
:root[data-theme-name="living-type"] .lt-about__body {
  max-width: 68ch;
  font-size: var(--lt-step-1);
  line-height: 1.65;
}
/* No drop cap: the page title is this theme's one large letterform. */
:root[data-theme-name="living-type"] .lt-about__body p:first-of-type::first-letter {
  float: none;
  padding: 0;
  font-family: inherit;
  font-size: inherit;
  font-weight: inherit;
  line-height: inherit;
  color: inherit;
}
:root[data-theme-name="living-type"] .lt-about__body :where(h2, h3) {
  margin-top: 2.5em;
  color: var(--lt-ink);
  font-size: var(--lt-step-3);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.15;
}
:root[data-theme-name="living-type"] .lt-about__body :where(h2, h3) a {
  color: var(--lt-ink);
  text-decoration: none;
}
</style>
