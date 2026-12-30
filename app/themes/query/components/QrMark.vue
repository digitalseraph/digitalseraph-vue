<script setup lang="ts">
import { VIEW_NAMES } from "~/themes/registry";
import type { MarkProps } from "~/themes/hands-on/mark";

const props = defineProps<MarkProps>();
const { projects } = useContentIndex();
const MOST = 12;

/** A project asks for its own stack; other pages for what the projects use most. */
const choices = computed(() => {
  if (props.stack) return props.stack;
  const uses = new Map<string, number>();
  for (const name of projects.value.flatMap((p) => p.stack)) uses.set(name, (uses.get(name) ?? 0) + 1);
  return [...uses].sort(([, a], [, b]) => b - a).slice(0, MOST).map(([name]) => name);
});
const picked = ref<string | null>(null);
const projectsWith = (name: string) => projects.value.filter((p) => p.stack.includes(name));
/** A project starts with something that another project uses too; the other pages each with their own. */
const first = computed(() =>
  (props.stack ? choices.value.find((c) => projectsWith(c).length > 1) : choices.value[VIEW_NAMES.indexOf(props.page) % choices.value.length]) ?? choices.value[0],
);
const technology = computed(() => picked.value ?? first.value);
const found = computed(() => (technology.value ? projectsWith(technology.value) : []));
</script>

<template>
  <div v-if="choices.length" class="qr-mark">
    <p class="qr-query qr-mark__query"><span><b>select</b> project <b>from</b> work <b>where</b> stack <b>has</b> <strong>{{ technology }}</strong></span></p>
    <div class="qr-mark__choices" role="group" aria-label="Technology">
      <button v-for="(c, i) in choices" :key="c" type="button" class="qr-choice" :class="`qr-kind--${(i % 7) + 1}`" :aria-pressed="c === technology" @click="picked = c">{{ c }}</button>
    </div>
    <TransitionGroup name="qr-found" tag="ul" class="qr-mark__found" role="list" aria-live="polite">
      <li v-for="p in found" :key="p.slug">
        <NuxtLink :to="`/work/${p.slug}`" class="m-link" :aria-current="p.slug === slug ? 'page' : undefined">{{ p.title }}</NuxtLink> {{ p.year }}
      </li>
    </TransitionGroup>
  </div>
</template>

<style>
.qr-mark__query {
  margin: 0;
}
.qr-mark__query strong {
  padding: 0.125rem 0.5rem;
  border-radius: 0.375rem;
  background: var(--qr-field);
  color: var(--qr-on-field);
}
.qr-mark__choices {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  margin: 0.75rem 0;
}
.qr-choice {
  min-height: 44px;
  padding: 0 0.875rem;
  border: 0;
  border-radius: 0.5rem;
  background: var(--qr-kind);
  color: var(--qr-on-kind);
  font: inherit;
  font-size: 0.9375rem;
  font-weight: 700;
  cursor: pointer;
  transition: transform var(--m-out) var(--ease);
}
.qr-choice[aria-pressed="true"] {
  box-shadow: 0 0 0 3px var(--hw-ground), 0 0 0 6px var(--hw-ink);
}
.qr-choice:focus-visible {
  outline: 3px solid var(--qr-focus);
  outline-offset: 7px;
}
.qr-mark__found {
  position: relative;
  min-height: 8.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--hw-muted);
  font-variant-numeric: tabular-nums;
}
.qr-mark__found a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  margin-right: 0.5rem;
  color: var(--hw-ink);
  font-size: var(--hw-step-1);
  font-weight: 700;
}
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .qr-choice:hover {
    transform: translateY(-2px);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .qr-found-enter-active,
  .qr-found-leave-active,
  .qr-found-move {
    transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms;
  }
  .qr-found-leave-active {
    position: absolute;
  }
  .qr-found-enter-from,
  .qr-found-leave-to {
    opacity: 0;
    transform: translateX(2rem);
  }
}
</style>
