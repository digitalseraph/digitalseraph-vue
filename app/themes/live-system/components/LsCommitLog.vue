<script setup lang="ts">
import type { Commit } from "../engine/commits";
import { fmtDate } from "~/utils/resumeDate";

const props = defineProps<{
  commits: Commit[];
  /** What the checked-out commit says about the work, by its hash. */
  textOf: (commit: Commit) => string;
}>();
const current = defineModel<string>({ required: true });

const list = ref<HTMLElement | null>(null);
const checkedOut = computed(() => props.commits.find((c) => c.hash === current.value) ?? props.commits[0]);
const isBetween = (i: number): boolean => i > 0 && i < props.commits.length - 1;

function onKey(event: KeyboardEvent, index: number): void {
  const to = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: props.commits.length - 1 }[event.key];
  const next = to === undefined ? undefined : props.commits[to];
  if (!next) return;
  event.preventDefault();
  current.value = next.hash;
  list.value?.querySelector<HTMLElement>(`[data-hash="${next.hash}"] button`)?.focus();
}

// Drag along the graph to go through the years.
function onDrag(event: PointerEvent): void {
  // Only on the graph: over the text, a drag selects text.
  if (!event.buttons || !(event.target as Element).closest(".ls-commit__graph")) return;
  const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-hash]");
  if (row?.dataset.hash) current.value = row.dataset.hash;
}
</script>

<template>
  <div class="ls-log">
    <p class="ls-log__command" aria-hidden="true">git checkout {{ checkedOut?.isHead ? "main" : checkedOut?.hash }}</p>
    <ol ref="list" class="ls-log__list" role="list" aria-label="My career as commits, newest first" @pointermove="onDrag">
      <li
        v-for="(c, i) in commits"
        :key="c.hash"
        class="ls-commit"
        :class="{ 'is-current': c === checkedOut, 'is-branch': c.isFreelance, 'is-first': i === 0, 'is-last': i === commits.length - 1 }"
        :data-hash="c.hash"
      >
        <span class="ls-commit__graph" aria-hidden="true">
          <template v-if="c.isFreelance && isBetween(i)">
            <svg class="ls-commit__merge" viewBox="0 0 24 22"><path d="M2 0C2 14 20 6 20 22" /></svg>
            <svg class="ls-commit__fork" viewBox="0 0 24 22"><path d="M20 0C20 16 2 8 2 22" /></svg>
          </template>
          <i class="ls-commit__dot" />
        </span>
        <button type="button" class="ls-commit__head" :aria-current="c === checkedOut || undefined" @click="current = c.hash" @keydown="onKey($event, i)">
          <span class="ls-commit__subject">{{ c.subject }}</span>
          <span v-if="c.isHead" class="ls-ref">HEAD, main</span>
          <span v-if="c.isFreelance" class="ls-ref ls-ref--branch">freelance</span>
          <span class="ls-commit__hash">{{ c.hash }}</span>
        </button>
        <div v-if="c === checkedOut" class="ls-commit__body">
          <p class="ls-commit__date">{{ fmtDate(c.job.start) }} to {{ fmtDate(c.job.end) }}</p>
          <p class="ls-commit__role">{{ c.job.role }}, {{ c.job.company }}</p>
          <p class="ls-commit__text">{{ textOf(c) }}</p>
          <NuxtLink :to="c.work ? `/work/${c.work}` : '/resume'" class="m-link ls-commit__link">
            {{ c.work ? "Read the case study" : "See it on my résumé" }}
          </NuxtLink>
        </div>
      </li>
    </ol>
  </div>
</template>

<style>
.ls-log {
  overflow: hidden;
  border-radius: var(--hw-radius);
  background: var(--hw-surface);
}
.ls-log__command {
  margin: 0;
  padding: 0.75rem 1.125rem;
  background: var(--ls-panel);
  color: var(--ls-panel-ink);
  font-family: var(--font-mono);
  font-size: 0.875rem;
}
.ls-log__list {
  margin: 0;
  padding: 0.5rem 0;
  list-style: none;
}
.ls-commit {
  --ls-lane: 1.625rem;
  position: relative;
  padding-left: 4rem;
}
.ls-commit.is-current {
  background: var(--ls-picked);
}
/* The graph: the main lane runs through every row, a branch leaves it and comes back. */
.ls-commit__graph {
  position: absolute;
  inset: 0 auto 0 0;
  width: 4rem;
  touch-action: none;
  cursor: ns-resize;
}
.ls-commit__graph::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: calc(var(--ls-lane) - 1.5px);
  width: 3px;
  background: var(--ls-main);
}
.ls-commit.is-first .ls-commit__graph::before {
  top: 22px;
}
.ls-commit.is-last .ls-commit__graph::before {
  bottom: auto;
  height: 22px;
}
.ls-commit__graph svg {
  position: absolute;
  left: calc(var(--ls-lane) - 2px);
  width: 24px;
  height: 22px;
  overflow: visible;
}
.ls-commit__merge {
  top: 0;
}
.ls-commit__fork {
  bottom: 0;
}
.ls-commit__graph path {
  fill: none;
  stroke: var(--ls-branch);
  stroke-width: 3;
}
.ls-commit.is-branch .ls-commit__graph::after {
  content: "";
  position: absolute;
  top: 22px;
  bottom: 22px;
  left: calc(var(--ls-lane) + 16.5px);
  width: 3px;
  background: var(--ls-branch);
}
.ls-commit__dot {
  position: absolute;
  top: 22px;
  left: var(--ls-lane);
  z-index: 1;
  width: 14px;
  height: 14px;
  border: 3px solid var(--ls-main);
  border-radius: 50%;
  background: var(--hw-surface);
  transform: translate(-50%, -50%);
  transition: transform 260ms var(--ease-enter), background-color var(--m-out) var(--ease);
}
.ls-commit.is-branch .ls-commit__dot {
  left: calc(var(--ls-lane) + 18px);
  border-color: var(--ls-branch);
}
.ls-commit.is-current .ls-commit__dot {
  background: var(--ls-head);
  transform: translate(-50%, -50%) scale(1.45);
}
.ls-commit__head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  min-height: 44px;
  padding: 0.25rem 1.125rem 0.25rem 0;
  border: 0;
  background: none;
  color: var(--hw-ink);
  font: inherit;
  line-height: 1.2;
  text-align: left;
  cursor: pointer;
}
.ls-commit__head:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.ls-commit__subject {
  flex: 1;
  min-width: 0;
  font-weight: 600;
}
.ls-commit.is-current .ls-commit__subject {
  font-weight: 800;
}
.ls-commit__hash {
  color: var(--hw-muted);
  font-family: var(--font-mono);
  font-size: 0.8125rem;
}
.ls-ref {
  flex: none;
  padding: 0.125rem 0.4375rem;
  border-radius: 0.375rem;
  background: var(--ls-head);
  color: var(--ls-on-head);
  font-family: var(--font-mono);
  font-size: 0.75rem;
}
.ls-ref--branch {
  background: var(--ls-branch-tag);
  color: var(--ls-on-branch-tag);
}
.ls-commit__body {
  padding: 0 1.125rem 0.5rem 0;
}
.ls-commit__body p {
  margin: 0;
}
.ls-commit__date {
  color: var(--hw-muted);
  font-family: var(--font-mono);
  font-size: 0.8125rem;
}
.ls-commit__role {
  font-weight: 700;
}
.ls-commit__text {
  color: var(--hw-muted);
  line-height: 1.42;
}
.ls-commit__link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 700;
}
@media (hover: hover) and (pointer: fine) {
  .ls-commit:not(.is-current):hover {
    background: var(--ls-hovered);
  }
}
@media (max-width: 480px) {
  .ls-commit__hash {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ls-commit__dot {
    transition: none;
  }
}
</style>
