<script setup lang="ts">
import type { AboutItem } from "#shared/types/content";

defineProps<{ about?: AboutItem | null }>();
</script>

<template>
  <section class="lt-page" aria-labelledby="about-title">
    <div class="lt-wrap">
      <h1 id="about-title" class="lt-page__title">{{ about?.title ?? "About" }}</h1>
      <div class="lt-about">
        <div v-if="about?.portrait?.src" class="about-portrait-frame lt-about__portrait" data-enter>
          <img
            class="about-portrait m-up"
            :src="about.portrait.src"
            :alt="about.portrait.alt"
            width="800"
            height="1000"
            decoding="async"
          >
        </div>
        <div class="prose lt-about__body">
          <ContentBody v-if="about" :value="about" />
        </div>
      </div>
    </div>
  </section>
</template>

<style>
/* Portrait first in reading order; from lg it sits right of the body, top-aligned. */
:root[data-theme-name="living-type"] .lt-about {
  display: grid;
  gap: var(--lt-step-5);
}
:root[data-theme-name="living-type"] .lt-about__portrait {
  max-width: 280px;
}
:root[data-theme-name="living-type"] .lt-about__portrait .about-portrait {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 4 / 5;
  object-fit: cover;
  outline: 1px solid color-mix(in srgb, var(--lt-ink) 12%, transparent);
  outline-offset: -1px;
}
@media (min-width: 1024px) {
  :root[data-theme-name="living-type"] .lt-about {
    /* The body caps itself at 68ch; 1fr lets the portrait column meet the right content edge. */
    grid-template-columns: minmax(0, 1fr) minmax(240px, 340px);
    align-items: start;
  }
  :root[data-theme-name="living-type"] .lt-about__portrait {
    grid-column: 2;
    grid-row: 1;
    max-width: none;
  }
  :root[data-theme-name="living-type"] .lt-about__body {
    grid-column: 1;
    grid-row: 1;
  }
}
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
