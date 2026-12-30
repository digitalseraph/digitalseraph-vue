<script setup lang="ts">
import PfResult from "./PfResult.vue";
import PfShow from "./PfShow.vue";
import type { ProjectRef } from "~/utils/resumeDispatcher";

defineProps<{ projects: ProjectRef[] }>();
/** The open project; the picture beside the list stays on it when it closes. */
const current = ref(0);
const isOpen = ref(true);
const id = useId();

function toggle(index: number): void {
  isOpen.value = index !== current.value || !isOpen.value;
  current.value = index;
}
</script>

<template>
  <div class="pf-folds">
    <ul class="pf-folds__list" role="list">
      <li v-for="(p, i) in projects" :key="p.slug" :class="{ 'is-open': isOpen && current === i }">
        <h3 class="pf-h3">
          <button type="button" :aria-expanded="isOpen && current === i" :aria-controls="`${id}-${i}`" @click="toggle(i)">
            <span class="pf-plus" aria-hidden="true" />{{ p.title }}<span class="pf-folds__year">{{ p.year }}</span>
          </button>
        </h3>
        <div :id="`${id}-${i}`" class="pf-fold">
          <div>
            <PfResult :slug="p.slug" />
            <p class="pf-text">{{ p.summary }}</p>
            <PfShow class="pf-folds__inline" :slug="p.slug" :stack="p.stack" />
            <NuxtLink :to="`/work/${p.slug}`" class="m-link pf-more" :aria-label="`Read the case study: ${p.title}`">Read the case study</NuxtLink>
          </div>
        </div>
      </li>
    </ul>
    <PfShow v-if="projects[current]" :key="current" class="pf-folds__view pf-swap" :slug="projects[current]!.slug" :stack="projects[current]!.stack" />
  </div>
</template>

<style>
.pf-folds {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: clamp(2rem, 5vw, 4rem);
  align-items: start;
}
.pf-folds__list {
  margin: 0;
  padding: 0;
  border-bottom: 1px solid var(--pf-rule);
  list-style: none;
}
.pf-folds__list > li {
  border-top: 1px solid var(--pf-rule);
}
.pf-folds__list button {
  display: flex;
  align-items: center;
  gap: 1rem;
  width: 100%;
  min-height: 4.5rem;
  padding: 0.5rem 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-align: left;
  cursor: pointer;
  transition: padding var(--pf-mid) var(--ease), color var(--m-out) var(--ease);
}
.pf-folds__year {
  margin-left: auto;
  color: var(--hw-muted);
  font-family: var(--font-display);
  font-size: 1rem;
  font-weight: 500;
  letter-spacing: 0;
}
/* A plus that turns into a minus. */
.pf-plus {
  position: relative;
  flex: none;
  width: 16px;
  height: 16px;
}
.pf-plus::before,
.pf-plus::after {
  content: "";
  position: absolute;
  inset: 7px 0;
  background: currentColor;
  transition: transform var(--pf-mid) var(--ease);
}
.pf-plus::after {
  transform: rotate(90deg);
}
[aria-expanded="true"] > .pf-plus::after {
  transform: none;
}
.pf-fold {
  display: grid;
  grid-template-rows: 0fr;
  visibility: hidden;
  transition: grid-template-rows var(--pf-mid) var(--ease), visibility var(--pf-mid);
}
.pf-fold > div {
  display: grid;
  gap: 0.6rem;
  justify-items: start;
  min-height: 0;
  /* Room for the focus ring of the link. */
  margin-inline: -4px;
  padding-inline: 4px;
  overflow: hidden;
}
.is-open > .pf-fold {
  grid-template-rows: 1fr;
  visibility: visible;
}
.is-open > .pf-fold .pf-more {
  margin-bottom: 0.75rem;
}
.pf-folds__inline {
  display: none;
}
.pf-folds__view {
  position: sticky;
  top: 10rem;
}
@media (hover: hover) and (pointer: fine) {
  .pf-folds__list button:hover {
    color: var(--accent);
  }
  @media (prefers-reduced-motion: no-preference) {
    .pf-folds__list button:hover {
      padding-left: 0.5rem;
    }
  }
}
@media (max-width: 899px) {
  .pf-folds {
    grid-template-columns: minmax(0, 1fr);
  }
  .pf-folds__view {
    display: none;
  }
  .pf-folds__inline {
    display: grid;
    width: 100%;
  }
}
</style>
