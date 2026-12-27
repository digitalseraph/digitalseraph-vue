<script setup lang="ts">
import { computed, ref, useId } from "vue";
import DbBoard from "./DbBoard.vue";

interface SkillGroup {
  group: string;
  items: string[];
}

const props = defineProps<{ groups: SkillGroup[] }>();

const selected = ref(props.groups[0]?.group ?? "");
// False until the visitor picks a group: the stack board never flips on load, only on their choice.
const picked = ref(false);
const name = useId();
const headingId = useId();

const current = computed(() => props.groups.find((g) => g.group === selected.value) ?? props.groups[0]);
const rows = computed(() => (current.value?.items ?? []).map((text) => ({ text, as: "p" as const, size: "status" as const })));
</script>

<template>
  <div class="db-stack">
    <fieldset class="db-stack__picker">
      <legend class="db-stack__legend">Skill group</legend>
      <div class="db-stack__options">
        <label v-for="g in groups" :key="g.group" class="db-stack__option">
          <input v-model="selected" class="db-stack__radio" type="radio" :name="name" :value="g.group" @change="picked = true">
          <span class="db-stack__face">{{ g.group }}</span>
        </label>
      </div>
    </fieldset>

    <div v-if="current" class="db-stack__panel" role="region" :aria-labelledby="headingId">
      <h3 :id="headingId" class="db-stack__heading">{{ current.group }}</h3>
      <!-- Re-keyed per group, so a new board mounts and its tiles flip in once; re-renders never replay it. -->
      <DbBoard :key="current.group" :rows="rows" :enter="picked" />
    </div>
  </div>
</template>

<style>
:root[data-theme-name="departures-board"] .db-stack__picker {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
:root[data-theme-name="departures-board"] .db-stack__legend {
  margin-bottom: 0.875rem;
  padding: 0;
  color: var(--db-muted);
  font-family: var(--font-mono);
  font-size: 0.75rem;
}
:root[data-theme-name="departures-board"] .db-stack__options {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
:root[data-theme-name="departures-board"] .db-stack__option {
  position: relative;
  display: inline-flex;
}
/* The native radio stays in the tab order and answers the arrow keys; only its face is drawn. */
:root[data-theme-name="departures-board"] .db-stack__radio {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
:root[data-theme-name="departures-board"] .db-stack__face {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 1rem;
  border: 1px solid var(--db-line);
  border-radius: 4px;
  color: var(--db-muted);
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  font-weight: 500;
  transition: color var(--m-out) var(--ease), background-color var(--m-out) var(--ease), border-color var(--m-out) var(--ease);
}
:root[data-theme-name="departures-board"] .db-stack__radio:checked + .db-stack__face {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--on-accent);
}
/* Forced colors drop author backgrounds: restate the checked face with system colours. */
@media (forced-colors: active) {
  :root[data-theme-name="departures-board"] .db-stack__radio:checked + .db-stack__face {
    forced-color-adjust: none;
    border-color: Highlight;
    background: Highlight;
    color: HighlightText;
  }
}
:root[data-theme-name="departures-board"] .db-stack__radio:focus-visible + .db-stack__face {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  transition: none;
}
@media (hover: hover) and (pointer: fine) {
  :root[data-theme-name="departures-board"] .db-stack__radio:not(:checked):hover + .db-stack__face {
    border-color: var(--accent);
    color: var(--db-ink);
  }
}

:root[data-theme-name="departures-board"] .db-stack__panel {
  margin-top: clamp(2rem, 4vw, 3rem);
  padding-top: 1.25rem;
  border-top: 1px solid var(--db-line);
}
:root[data-theme-name="departures-board"] .db-stack__heading {
  margin: 0 0 1.25rem;
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  font-weight: 500;
  text-transform: uppercase;
}
/* The group's items as a board of lines, filled left to right so the flip order reads row after row. */
:root[data-theme-name="departures-board"] .db-stack .db-board {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
  gap: 0.75rem 2rem;
}
:root[data-theme-name="departures-board"] .db-stack .db-board__row--status {
  color: var(--db-ink);
}

@media (prefers-reduced-motion: reduce) {
  :root[data-theme-name="departures-board"] .db-stack__face {
    transition: none;
  }
}
</style>
