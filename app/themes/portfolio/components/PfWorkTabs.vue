<script setup lang="ts">
import PfResult from "./PfResult.vue";
import PfShow from "./PfShow.vue";
import type { ProjectRef } from "~/utils/resumeDispatcher";

const props = defineProps<{ projects: ProjectRef[] }>();
const current = ref(0);
const project = computed(() => props.projects[current.value]);
const id = useId();
const tabs = ref<HTMLElement | null>(null);

function onKey(event: KeyboardEvent, index: number): void {
  const { length } = props.projects;
  const to = { ArrowRight: index + 1, ArrowLeft: index + length - 1, Home: 0, End: length - 1 }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  current.value = to % length;
  tabs.value?.querySelectorAll<HTMLElement>("[role=tab]")[current.value]?.focus();
}

// The line under the tabs slides to the current one, so its place has to be measured.
const line = ref({ left: 0, width: 0 });
function measure(): void {
  const tab = tabs.value?.querySelectorAll<HTMLElement>("[role=tab]")[current.value];
  if (tab) line.value = { left: tab.offsetLeft, width: tab.offsetWidth };
}
let size: ResizeObserver | undefined;
onMounted(() => {
  size = new ResizeObserver(measure);
  size.observe(tabs.value!);
  void document.fonts.ready.then(measure);
});
onBeforeUnmount(() => size?.disconnect());
watch(current, () => void nextTick(measure));
</script>

<template>
  <div class="pf-tabbed">
    <div ref="tabs" class="pf-tabs" role="tablist" aria-label="Projects">
      <button
        v-for="(p, i) in projects" :id="`${id}-${i}`" :key="p.slug" type="button" role="tab"
        :aria-selected="current === i" :aria-controls="`${id}-panel`" :tabindex="current === i ? 0 : -1"
        @click="current = i" @keydown="onKey($event, i)"
      >{{ p.title }}</button>
      <span class="pf-tabs__line" aria-hidden="true" :style="{ transform: `translateX(${line.left}px) scaleX(${line.width})` }" />
    </div>
    <div v-if="project" :id="`${id}-panel`" :key="project.slug" class="pf-stage pf-swap" role="tabpanel" :aria-labelledby="`${id}-${current}`">
      <div class="pf-stage__text">
        <h3 class="pf-stage__title">{{ project.title }}</h3>
        <PfResult :slug="project.slug" />
        <p class="pf-text">{{ project.summary }}</p>
        <dl class="pf-facts">
          <div><dt>Role</dt><dd>{{ project.role }}</dd></div>
          <div><dt>Year</dt><dd>{{ project.year }}</dd></div>
          <div><dt>Built with</dt><dd>{{ project.stack.slice(0, 5).join(", ") }}</dd></div>
        </dl>
        <NuxtLink :to="`/work/${project.slug}`" class="m-link pf-more" :aria-label="`Read the case study: ${project.title}`">Read the case study</NuxtLink>
      </div>
      <PfShow :slug="project.slug" :stack="project.stack" />
    </div>
  </div>
</template>

<style>
.pf-tabbed {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.pf-tabs {
  position: relative;
  display: flex;
  flex: none;
  gap: 1.5rem;
  overflow-x: auto;
  scrollbar-width: none;
}
.pf-tabs button {
  flex: none;
  max-width: 15rem;
  min-height: 48px;
  padding: 0;
  overflow: hidden;
  border: 0;
  background: none;
  color: var(--hw-muted);
  font: inherit;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--m-out) var(--ease);
}
.pf-tabs [aria-selected="true"] {
  color: var(--hw-ink);
}
.pf-tabs button:focus-visible {
  outline-offset: -3px;
}
.pf-tabs__line {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 1px;
  height: 3px;
  background: var(--accent);
  transform-origin: 0 0;
  transition: transform var(--pf-mid) var(--ease);
}
.pf-stage {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  gap: 1.5rem 2.25rem;
  align-items: center;
  padding-top: 1.25rem;
}
.pf-stage__text {
  display: grid;
  gap: 0.75rem;
  justify-items: start;
}
.pf-stage__title {
  margin: 0;
  color: var(--hw-ink);
  font-family: var(--pf-head);
  font-size: clamp(1.5rem, 2.3vw, 2.125rem);
  font-weight: var(--hw-title-weight);
  letter-spacing: -0.03em;
  line-height: 1.08;
  text-wrap: balance;
}
.pf-facts {
  display: grid;
  gap: 0.25rem;
  margin: 0;
}
.pf-facts div {
  display: grid;
  grid-template-columns: 5rem minmax(0, 1fr);
  gap: 0.75rem;
}
.pf-facts dt {
  color: var(--hw-muted);
}
.pf-facts dd {
  margin: 0;
  font-weight: 600;
}
@media (hover: hover) and (pointer: fine) {
  .pf-tabs button:hover {
    color: var(--hw-ink);
  }
}
@media (max-width: 767px) {
  .pf-stage {
    grid-template-columns: minmax(0, 1fr);
  }
  .pf-stage .pf-show {
    order: -1;
  }
}
</style>
