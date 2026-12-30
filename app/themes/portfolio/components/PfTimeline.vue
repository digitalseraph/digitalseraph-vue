<script setup lang="ts">
import { timelineOf } from "../engine/career";
import type { Career } from "../useCareer";

const props = defineProps<{ career: Career }>();
const { jobs, picked, matches, technology, pick } = props.career;

const LANE = 48;
const TOP = 28;
const axis = ref<HTMLElement | null>(null);
/** A guess until the board is measured. */
const width = ref(1000);
const timeline = computed(() => timelineOf(jobs.value, width.value));
const isOut = (id: string): boolean => !!technology.value && !matches.value.some((j) => j.id === id);

let size: ResizeObserver | undefined;
onMounted(() => {
  size = new ResizeObserver(([entry]) => (width.value = Math.max(entry!.contentRect.width, 1)));
  size.observe(axis.value!);
});
onBeforeUnmount(() => size?.disconnect());
</script>

<template>
  <!-- Narrow screens show the same buttons as a list. -->
  <div ref="axis" class="pf-axis" role="group" aria-label="Jobs, newest first" :style="{ height: `${TOP + timeline.lanes * LANE}px` }">
    <span v-for="y in timeline.years" :key="y.year" class="pf-axis__year" aria-hidden="true" :style="{ left: `${y.left}%` }">{{ y.year }}</span>
    <button
      v-for="(job, i) in jobs" :key="job.id" type="button" class="pf-job" :class="{ 'is-out': isOut(job.id), 'is-match': technology && !isOut(job.id), 'is-at-end': timeline.bars[i]!.isNameAtEnd }"
      :aria-pressed="picked?.id === job.id" :aria-label="`${job.company}, ${job.role}, ${job.years}`"
      :style="{ left: `${timeline.bars[i]!.left}%`, top: `${TOP + timeline.bars[i]!.lane * LANE}px`, width: `${timeline.bars[i]!.width}%` }"
      @click="pick(job.id)"
    ><span class="pf-job__bar" /><span class="pf-job__name">{{ job.company }}</span><span class="pf-job__years">{{ job.years }}</span></button>
  </div>
</template>

<style>
.pf-axis {
  position: relative;
}
.pf-axis__year {
  position: absolute;
  top: 0;
  bottom: 0;
  padding-left: 6px;
  border-left: 1px solid var(--pf-rule);
  color: var(--hw-muted);
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}
.pf-job {
  position: absolute;
  min-width: 24px;
  height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--hw-muted);
  font: inherit;
  font-size: 0.9375rem;
  font-weight: 600;
  line-height: 1.5;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--m-out) var(--ease);
}
.pf-job.is-at-end .pf-job__name {
  position: absolute;
  right: 0;
}
.pf-job__bar {
  display: block;
  height: 12px;
  margin-bottom: 4px;
  border-radius: 4px;
  background: var(--hw-muted);
  transition: background-color var(--m-out) var(--ease), opacity var(--pf-mid) var(--ease), transform var(--m-out) var(--ease);
}
.pf-job__years {
  display: none;
}
/* Only the bar fades: the name can still be read, and the button still works. */
.pf-job.is-out .pf-job__bar {
  opacity: 0.25;
}
.pf-job.is-match {
  color: var(--hw-ink);
}
.pf-job[aria-pressed="true"] {
  color: var(--hw-ink);
}
.pf-job[aria-pressed="true"] .pf-job__bar {
  background: var(--accent);
  transform: scaleY(1.35);
}
@media (hover: hover) and (pointer: fine) {
  .pf-job:hover {
    color: var(--hw-ink);
  }
  .pf-job:hover .pf-job__bar {
    background: var(--accent);
  }
}
@media (max-width: 767px) {
  .pf-axis {
    display: grid;
    height: auto !important;
  }
  .pf-axis__year,
  .pf-job__bar {
    display: none;
  }
  .pf-job {
    position: static;
    display: flex;
    gap: 1rem;
    align-items: center;
    justify-content: space-between;
    width: auto !important;
    padding-left: 0.875rem;
    box-shadow: inset 3px 0 var(--pf-rule);
    white-space: normal;
    transition: box-shadow var(--m-out) var(--ease), color var(--m-out) var(--ease);
  }
  .pf-job.is-at-end .pf-job__name {
    position: static;
  }
  .pf-job.is-match {
    box-shadow: inset 3px 0 var(--hw-ink);
    font-weight: 750;
  }
  .pf-job__years {
    display: block;
    flex: none;
    font-weight: 400;
  }
  .pf-job[aria-pressed="true"] {
    box-shadow: inset 3px 0 var(--accent);
  }
}
</style>
