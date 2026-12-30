<script setup lang="ts">
import HwHomeSections from "~/themes/hands-on/components/HwHomeSections.vue";
import BhBugs from "../components/BhBugs.vue";
import BhIssues from "../components/BhIssues.vue";
import { homeBreakages, type Breakage } from "../engine/bugs";
import { useBugs } from "../useBugs";

const FIRST = 6;
const ON_FRIDAY = 8;

const resume = useResume();
const { projects } = useContentIndex();
const name = computed(() => resume.value?.header.name ?? "David Miller");
const cards = computed(() => projects.value.slice(0, 5));
/** Words of letters; every letter has its number in the whole name. */
const words = computed(() => {
  let index = 0;
  return name.value.split(/\s+/).map((word) => [...word].map((letter) => ({ letter, index: index++ })));
});

const possible = (): Breakage[] => homeBreakages(name.value, cards.value.map((p) => p.title));
const field = ref<HTMLElement | null>(null);
const bugs = useBugs(field, () => possible().slice(0, FIRST));
const is = (id: string): boolean => bugs.broken.value.has(id);

/** More bugs than before, and not the same ones. */
function deploy(): void {
  const shuffled = possible().map((b) => ({ b, at: Math.random() })).sort((a, b) => a.at - b.at).map(({ b }) => b);
  bugs.release(shuffled.slice(0, ON_FRIDAY));
}
</script>

<template>
  <div>
    <section ref="field" class="bh-home" aria-label="Introduction">
      <BhBugs :bugs="bugs" />
      <div class="hw-wrap bh-home__grid">
        <div class="bh-home__text">
          <h1 class="bh-name">
            <span class="sr-only">{{ name }}</span>
            <span v-for="(letters, w) in words" :key="w" class="bh-name__word" aria-hidden="true">
              <span v-for="l in letters" :key="l.index" :class="{ 'is-gone': is(`letter-${l.index}`) }">{{ l.letter }}</span>
            </span>
          </h1>
          <p class="bh-home__role"><span :class="{ 'is-backwards': is('backwards') }">{{ resume?.header.title }}</span></p>
          <p class="bh-home__lead" :class="{ 'is-huge': is('huge') }">
            I fix what's broken, and write the test that keeps it fixed. This page has a few bugs. Catch them.
          </p>
          <p class="bh-home__actions">
            <NuxtLink to="/contact" class="m-btn m-btn--primary bh-home__button" :class="{ 'is-slipping': is('button') }">Write to me</NuxtLink>
            <NuxtLink to="/resume" class="m-btn m-btn--secondary">View résumé</NuxtLink>
          </p>
        </div>
        <BhIssues :bugs="bugs" heading-level="h2" class="bh-home__issues" @deploy="deploy" />
        <ul class="bh-cards" role="list">
          <li v-for="(p, i) in cards" :key="p.slug">
            <NuxtLink
              :to="`/work/${p.slug}`"
              class="bh-card"
              :class="{ 'is-upside-down': is(`flip-${i}`), 'is-falling': is(`drop-${i}`), 'is-blurry': is(`blur-${i}`) }"
            >
              <strong>{{ p.title }}</strong>
              <span>{{ p.role }}, {{ p.year }}</span>
            </NuxtLink>
          </li>
        </ul>
      </div>
    </section>
    <HwHomeSections />
  </div>
</template>

<style>
.bh-home {
  position: relative;
  overflow-x: clip;
  padding-bottom: 2.5rem;
}
.bh-home__grid {
  display: grid;
  gap: clamp(1.5rem, 3vw, 2.5rem) clamp(2rem, 4vw, 4rem);
  padding-top: clamp(1.5rem, 4vw, 3.5rem);
}
.bh-home__text {
  min-width: 0;
}
.bh-name {
  margin: 0;
  font-size: clamp(4.5rem, 12vw, 11rem);
  font-weight: 700;
  letter-spacing: -0.06em;
  line-height: 0.84;
}
.bh-name__word {
  display: block;
}
.bh-name__word > span {
  display: inline-block;
  transition: opacity 150ms var(--ease);
}
.bh-name .is-gone {
  opacity: 0;
}
.bh-home__role {
  margin: 1.5rem 0 0;
  font-size: var(--hw-step-2);
  font-weight: 600;
}
.bh-home__role .is-backwards {
  direction: rtl;
  unicode-bidi: bidi-override;
}
.bh-home__lead {
  max-width: 36rem;
  margin: 0.5rem 0 0;
  color: var(--hw-muted);
  font-size: var(--hw-step-1);
}
.bh-home__lead.is-huge {
  font-size: clamp(1.75rem, 3.4vw, 2.75rem);
  line-height: 1.02;
}
.bh-home__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin: 1.5rem 0 0;
}
.hw-shell .bh-home__button {
  transform-origin: 0 0;
}
.hw-shell .bh-home__button.is-slipping {
  rotate: 11deg;
}
.bh-cards {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.bh-cards li {
  display: grid;
}
.bh-card {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 1rem 1.125rem;
  border-radius: var(--hw-radius);
  background: var(--hw-surface);
  color: var(--hw-ink);
  line-height: 1.25;
  text-decoration: none;
}
.bh-card strong {
  font-size: 1.3125rem;
  letter-spacing: -0.03em;
  line-height: 1.1;
}
.bh-card span {
  color: var(--hw-muted);
}
.bh-card.is-upside-down {
  rotate: 180deg;
}
.bh-card.is-falling {
  rotate: 8deg;
  translate: 0 1.5rem;
}
.bh-card.is-blurry {
  filter: blur(5px);
}
.bh-card.is-blurry:focus-visible {
  filter: none;
}
@media (prefers-reduced-motion: no-preference) {
  .bh-card,
  .hw-shell .bh-home__button {
    transition: rotate 500ms cubic-bezier(0.3, 1.4, 0.5, 1), translate 500ms cubic-bezier(0.3, 1.4, 0.5, 1), filter 300ms var(--ease);
  }
}
@media (hover: hover) and (pointer: fine) {
  .bh-card:hover {
    background: var(--hw-ink);
    color: var(--hw-ground);
  }
  .bh-card:hover span {
    color: inherit;
  }
}
@media (min-width: 1000px) {
  .bh-home__grid {
    grid-template-columns: minmax(0, 1fr) 23rem;
    align-items: center;
  }
  .bh-cards {
    grid-column: 1 / -1;
  }
}
@media (max-width: 899px) {
  .bh-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .bh-cards li:first-child {
    grid-column: 1 / -1;
  }
}
</style>
