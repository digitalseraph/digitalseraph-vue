<script setup lang="ts">
import HwMark from "../components/HwMark.vue";
import type { AboutItem } from "#shared/types/content";

defineProps<{ about?: AboutItem | null }>();
</script>

<template>
  <section class="hw-page" aria-labelledby="about-title">
    <div class="hw-wrap">
      <div class="hw-top">
        <h1 id="about-title" class="hw-page__title">{{ about?.title ?? "About" }}</h1>
        <HwMark page="about" />
      </div>
      <div class="hw-about">
        <div v-if="about?.portrait?.src" class="about-portrait-frame hw-about__portrait" data-enter>
          <img
            class="about-portrait m-up"
            :src="about.portrait.src"
            :alt="about.portrait.alt"
            width="800"
            height="1000"
            decoding="async"
          >
        </div>
        <div class="prose hw-about__body">
          <ContentBody v-if="about" :value="about" />
        </div>
      </div>
    </div>
  </section>
</template>

<style>
/* Portrait first in reading order; from lg it sits right of the body, top-aligned. */
.hw-shell .hw-about {
  display: grid;
  gap: var(--hw-step-5);
}
.hw-shell .hw-about__portrait {
  max-width: 280px;
}
.hw-shell .hw-about__portrait .about-portrait {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 4 / 5;
  object-fit: cover;
  outline: 1px solid color-mix(in srgb, var(--hw-ink) 12%, transparent);
  outline-offset: -1px;
}
@media (min-width: 1024px) {
  .hw-shell .hw-about {
    /* The body caps itself at 68ch; 1fr lets the portrait column meet the right content edge. */
    grid-template-columns: minmax(0, 1fr) minmax(240px, 340px);
    align-items: start;
  }
  .hw-shell .hw-about__portrait {
    grid-column: 2;
    grid-row: 1;
    max-width: none;
  }
  .hw-shell .hw-about__body {
    grid-column: 1;
    grid-row: 1;
  }
}
.hw-shell .hw-about__body {
  max-width: 68ch;
  font-size: var(--hw-step-1);
  line-height: 1.65;
}
/* No drop cap: the page title is this theme's one large letterform. */
.hw-shell .hw-about__body p:first-of-type::first-letter {
  float: none;
  padding: 0;
  font-family: inherit;
  font-size: inherit;
  font-weight: inherit;
  line-height: inherit;
  color: inherit;
}
.hw-shell .hw-about__body :where(h2, h3) {
  margin-top: 2.5em;
  color: var(--hw-ink);
  font-size: var(--hw-step-3);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.15;
}
.hw-shell .hw-about__body :where(h2, h3) a {
  color: var(--hw-ink);
  text-decoration: none;
}
</style>
