<script setup lang="ts">
import type { Bugs } from "../useBugs";

const props = defineProps<{ bugs: Bugs }>();
const { issues, splats, isPaused, isCalm, hold, fix } = props.bugs;
</script>

<template>
  <!-- For the pointer only: the list of issues has a button for each bug. -->
  <div class="bh-bugs" :class="{ 'is-still': isPaused || isCalm }" aria-hidden="true">
    <div v-for="s in splats" :key="s.key" class="bh-splat" :style="{ left: `${s.x}px`, top: `${s.y}px` }">
      <svg viewBox="0 0 100 100" :style="{ rotate: `${s.turn}deg` }"><path d="M50 22c9 0 9-14 15-14s2 14 10 18 16-6 19 0-12 10-12 19 15 9 14 16-16 0-20 7 6 17 0 21-11-11-19-10-8 15-15 14 0-15-7-20-17 5-21-1 11-9 11-17S9 45 11 38s15 2 20-4-4-17 2-20 8 8 17 8Z" /></svg>
      <span class="bh-splat__message">{{ s.message }}</span>
    </div>
    <template v-for="i in issues" :key="i.id">
      <button v-if="!i.isFixed" :ref="(el) => hold(i.id, el)" type="button" tabindex="-1" class="bh-bug" :class="`bh-bug--${i.colour}`" @click="fix(i.id)">
        <svg viewBox="0 0 64 64">
          <g class="bh-bug__legs"><path d="M20 26 8 18 3 22" /><path d="M44 26 56 18 61 22" /><path d="M18 36H5L1 42" /><path d="M46 36H59L63 42" /><path d="M20 46 10 54 11 61" /><path d="M44 46 54 54 53 61" /></g>
          <path class="bh-bug__feelers" d="M27 12Q22 2 15 4M37 12Q42 2 49 4" />
          <circle class="bh-bug__dark" cx="32" cy="17" r="10" />
          <circle class="bh-bug__eye" cx="28" cy="13" r="2.4" /><circle class="bh-bug__eye" cx="36" cy="13" r="2.4" />
          <ellipse class="bh-bug__shell" cx="32" cy="38" rx="18" ry="20" />
          <path class="bh-bug__seam" d="M32 19V58" />
          <g class="bh-bug__dark"><circle cx="23" cy="31" r="3.7" /><circle cx="41" cy="31" r="3.7" /><circle cx="21" cy="43" r="3.2" /><circle cx="43" cy="43" r="3.2" /></g>
          <text v-if="i.letter" x="32" y="84" text-anchor="middle" transform="rotate(180 32 62)">{{ i.letter }}</text>
        </svg>
      </button>
    </template>
  </div>
</template>

<style>
.bh-bugs {
  position: absolute;
  inset: 0;
  z-index: 3;
  overflow: clip;
  pointer-events: none;
}
.bh-bug {
  position: absolute;
  top: 0;
  left: 0;
  width: 72px;
  height: 72px;
  margin: -36px;
  padding: 0;
  border: 0;
  background: none;
  cursor: crosshair;
  pointer-events: auto;
  touch-action: manipulation;
}
.bh-bug svg {
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 5px 4px var(--bh-shadow));
}
.bh-bug--1 { --bh-shell: var(--bh-shell-1); }
.bh-bug--2 { --bh-shell: var(--bh-shell-2); }
.bh-bug--3 { --bh-shell: var(--bh-shell-3); }
.bh-bug--4 { --bh-shell: var(--bh-shell-4); }
.bh-bug--5 { --bh-shell: var(--bh-shell-5); }
.bh-bug--6 { --bh-shell: var(--bh-shell-6); }
.bh-bug__shell { fill: var(--bh-shell); }
.bh-bug__dark { fill: var(--bh-black); }
.bh-bug__eye { fill: var(--bh-white); }
.bh-bug__legs,
.bh-bug__feelers,
.bh-bug__seam {
  fill: none;
  stroke: var(--bh-black);
  stroke-width: 3.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.bh-bug text {
  fill: var(--hw-ink);
  stroke: var(--hw-ground);
  stroke-width: 5;
  paint-order: stroke;
  font-family: var(--font-display);
  font-size: 64px;
  font-weight: 700;
}
.bh-splat {
  position: absolute;
  width: 110px;
  height: 110px;
  margin: -55px;
}
.bh-splat svg {
  fill: var(--bh-splat);
}
.bh-splat__message {
  position: absolute;
  bottom: 100%;
  left: 50%;
  padding: 0.5rem 0.8125rem;
  border-radius: 0.5rem;
  background: var(--hw-ink);
  color: var(--hw-ground);
  font-family: var(--font-mono);
  font-size: 0.875rem;
  white-space: nowrap;
  transform: translateX(-50%);
}
@media (prefers-reduced-motion: no-preference) {
  .bh-bugs:not(.is-still) .bh-bug__legs path {
    transform-origin: 32px 34px;
    animation: bh-walk 220ms linear infinite alternate;
  }
  .bh-bugs:not(.is-still) .bh-bug__legs path:nth-child(even) {
    animation-delay: -110ms;
  }
  .bh-splat svg {
    animation: bh-splat 2600ms ease-in forwards;
  }
  .bh-splat__message {
    animation: bh-message 2600ms var(--ease-enter) forwards;
  }
}
@keyframes bh-walk {
  from { transform: rotate(-7deg); }
  to { transform: rotate(7deg); }
}
@keyframes bh-splat {
  0% { scale: 0.3; }
  6% { scale: 1.12; }
  10%, 70% { scale: 1; opacity: 1; }
  100% { opacity: 0; }
}
@keyframes bh-message {
  0% { opacity: 0; transform: translate(-50%, 24px); }
  12%, 75% { opacity: 1; transform: translate(-50%, 0); }
  100% { opacity: 0; transform: translate(-50%, -12px); }
}
</style>
