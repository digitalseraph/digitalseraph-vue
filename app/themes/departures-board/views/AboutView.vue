<script setup lang="ts">
import type { AboutCollectionItem } from "@nuxt/content";
import DbBoard from "../components/DbBoard.vue";

defineProps<{ about?: AboutCollectionItem | null }>();
</script>

<template>
  <section class="db-page" aria-labelledby="about-title">
    <div class="db-wrap">
      <div class="db-page__title">
        <DbBoard :rows="[{ text: 'About', id: 'about-title', as: 'h1', size: 'title' }]" :enter="false" />
      </div>
      <div class="db-about">
        <div v-if="about?.portrait?.src" class="about-portrait-frame db-portrait">
          <img
            class="about-portrait"
            :src="about.portrait.src"
            :alt="about.portrait.alt"
            width="800"
            height="1000"
            decoding="async"
          >
          <span
            v-for="i in 6"
            :key="i"
            class="db-portrait__slat"
            aria-hidden="true"
            :style="{ '--i': i - 1 }"
          />
        </div>
        <div class="prose db-article__body db-about__body">
          <ContentRenderer v-if="about" :value="about" />
        </div>
      </div>
    </div>
  </section>
</template>

<style>
/* Portrait first in reading order; from lg it sits right of the body, top-aligned. */
:root[data-theme-name="departures-board"] .db-about {
  display: grid;
  gap: 2.5rem;
}
:root[data-theme-name="departures-board"] .db-portrait {
  position: relative;
  max-width: 280px;
  overflow: hidden;
  background: var(--db-tile);
  border: 1px solid var(--db-line);
  perspective: 600px;
}
:root[data-theme-name="departures-board"] .db-portrait .about-portrait {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 4 / 5;
  object-fit: cover;
}
/* The seam every board tile has across its middle. */
:root[data-theme-name="departures-board"] .db-portrait::after {
  content: "";
  position: absolute;
  inset: 50% 0 auto;
  height: 1px;
  background: var(--db-seam);
}
/* Six flaps fall away top to bottom, like the board's letters. Hidden at rest: only the running
   animation shows them (fill backwards), so the photo is never left covered. */
:root[data-theme-name="departures-board"] .db-portrait__slat {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(var(--i) * 100% / 6);
  height: calc(100% / 6 + 1px);
  background: var(--db-tile);
  transform-origin: top;
  visibility: hidden;
  animation: db-portrait-flap 420ms cubic-bezier(0.65, 0, 0.35, 1) backwards;
  animation-delay: calc(var(--i) * 70ms);
}
@keyframes db-portrait-flap {
  from { transform: rotateX(0); visibility: visible; }
  to { transform: rotateX(-90deg); visibility: visible; }
}
@media (prefers-reduced-motion: reduce) {
  :root[data-theme-name="departures-board"] .db-portrait__slat {
    display: none;
    animation: none;
  }
}
@media (min-width: 1024px) {
  :root[data-theme-name="departures-board"] .db-about {
    grid-template-columns: minmax(0, 1fr) minmax(240px, 340px);
    align-items: start;
  }
  :root[data-theme-name="departures-board"] .db-portrait {
    grid-column: 2;
    grid-row: 1;
    max-width: none;
  }
  :root[data-theme-name="departures-board"] .db-about__body {
    grid-column: 1;
    grid-row: 1;
  }
}
</style>
