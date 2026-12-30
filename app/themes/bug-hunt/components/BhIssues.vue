<script setup lang="ts">
import type { Bugs } from "../useBugs";

const props = defineProps<{ bugs: Bugs; headingLevel: "h2" | "p" }>();
const emit = defineEmits<{ deploy: [] }>();
const { issues, open, isPaused, isCalm, isReady, news, fix } = props.bugs;

const root = ref<HTMLElement | null>(null);
const title = computed(() => (open.value ? `${open.value} open ${open.value > 1 ? "issues" : "issue"}` : "No known bugs"));

/** The button goes away with its issue: the focus moves on to the next one. */
async function focusNext(): Promise<void> {
  await nextTick();
  root.value?.querySelector<HTMLElement>("li button, .bh-issues__deploy")?.focus();
}
function fixIt(id: string): void {
  fix(id);
  void focusNext();
}
function deploy(): void {
  emit("deploy");
  void focusNext();
}
</script>

<template>
  <div ref="root" class="bh-issues">
    <div class="bh-issues__head">
      <component :is="headingLevel" class="bh-issues__title">{{ isReady ? title : "Open issues" }}</component>
      <button v-if="!isCalm && open" type="button" class="bh-issues__pause" @click="isPaused = !isPaused">{{ isPaused ? "Let them go" : "Freeze them" }}</button>
    </div>
    <ul class="bh-issues__list" role="list">
      <li v-for="i in issues" :key="i.id" :class="{ 'is-fixed': i.isFixed }">
        <span>{{ i.issue }}<span v-if="i.isFixed" class="sr-only">, fixed</span></span>
        <button v-if="!i.isFixed" type="button" :aria-label="`Fix: ${i.issue}`" @click="fixIt(i.id)">Fix</button>
      </li>
    </ul>
    <button v-if="isReady && !open" type="button" class="m-btn m-btn--primary bh-issues__deploy" @click="deploy">Deploy on a Friday</button>
    <p class="sr-only" role="status">{{ news }}</p>
  </div>
</template>

<style>
.bh-issues {
  position: relative;
  z-index: 4;
  padding: 1.25rem;
  border-radius: var(--hw-radius);
  background: var(--hw-surface);
}
.bh-issues__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
}
.bh-issues__title {
  margin: 0;
  font-size: var(--hw-step-2);
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.1;
}
.bh-issues__list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.bh-issues li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 48px;
  border-top: 1px solid var(--hw-line);
  font-weight: 600;
  line-height: 1.2;
}
.bh-issues li.is-fixed {
  color: var(--hw-muted);
  font-weight: 400;
  text-decoration: line-through;
}
.bh-issues li button,
.bh-issues__pause {
  flex: none;
  min-height: 40px;
  padding: 0 0.875rem;
  border: 0;
  border-radius: 0.5rem;
  background: var(--hw-ink);
  color: var(--hw-ground);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.bh-issues__pause {
  background: none;
  color: var(--hw-ink);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.bh-issues button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.bh-issues__deploy {
  width: 100%;
  margin-top: 0.75rem;
}
@media (hover: hover) and (pointer: fine) {
  .bh-issues li button:hover {
    background: var(--accent);
    color: var(--on-accent);
  }
}
</style>
