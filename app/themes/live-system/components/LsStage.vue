<script setup lang="ts">
import LsCanvas from "./LsCanvas.vue";
import type { Scene } from "../engine/scenes";

defineProps<{ scene: Scene }>();
const traffic = ref(4);
</script>

<template>
  <LsCanvas v-slot="live" :scene="scene" class="ls-stage">
    <div class="ls-panel">
      <div class="ls-panel__row">
        <button type="button" class="ls-btn ls-btn--alarm" :aria-disabled="live.isOutage.value" @click="live.startOutage">Cause an outage</button>
        <label class="ls-panel__traffic">
          Traffic
          <input v-model.number="traffic" type="range" min="1" max="10" @input="live.setTraffic(traffic)">
        </label>
        <button v-if="!live.isCalm.value" type="button" class="ls-btn" @click="live.isPaused.value = !live.isPaused.value">
          {{ live.isPaused.value ? "Play" : "Pause" }}
        </button>
        <p class="ls-panel__count"><b>{{ live.stats.answered }}</b> answered</p>
        <p class="ls-panel__count" :class="{ 'is-bad': live.stats.lost }"><b>{{ live.stats.lost }}</b> lost</p>
      </div>
      <div class="ls-panel__row" role="group" aria-label="Switch a server off">
        <span class="ls-panel__label" aria-hidden="true">Switch off</span>
        <button
          v-for="s in live.servers"
          :key="s.name"
          type="button"
          class="ls-btn ls-btn--small"
          :aria-label="`Switch off ${s.label}`"
          :aria-disabled="!live.nextOf(s.ids)"
          @click="live.switchOff(s.ids)"
        >{{ s.label }}</button>
      </div>
      <p class="ls-panel__news" role="status">{{ live.news.value }}</p>
    </div>
  </LsCanvas>
</template>

<style>
.ls-stage {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.ls-stage canvas {
  flex: 1;
  min-height: 0;
}
.ls-panel {
  display: grid;
  gap: 0.25rem;
  padding: 0.875rem 1.25rem;
  border-radius: var(--hw-radius);
  background: var(--ls-panel);
  color: var(--ls-panel-ink);
}
.ls-panel__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 1rem;
}
.ls-panel__traffic {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-weight: 600;
}
.ls-panel__traffic input {
  width: 8.5rem;
  height: 44px;
  accent-color: var(--ls-red);
}
.ls-panel__count {
  margin: 0;
  font-variant-numeric: tabular-nums;
}
.ls-panel__count b {
  font-size: var(--hw-step-2);
}
.ls-panel__count.is-bad {
  color: var(--ls-panel-bad);
}
.ls-panel__label {
  font-weight: 600;
}
.ls-panel__news {
  min-height: 1.5em;
  margin: 0;
}
.ls-btn {
  min-height: 44px;
  padding: 0 1.125rem;
  border: 0;
  border-radius: calc(var(--hw-radius) * 0.7);
  background: var(--ls-panel-btn);
  color: inherit;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  transition: background-color var(--m-out) var(--ease), transform var(--m-out) var(--ease);
}
.ls-btn--small {
  padding: 0 0.75rem;
  font-weight: 600;
}
.ls-btn--alarm {
  background: var(--ls-alarm);
  color: var(--ls-on-alarm);
}
.ls-btn[aria-disabled="true"] {
  opacity: 0.6;
  cursor: default;
}
.ls-btn:focus-visible,
.ls-panel input:focus-visible {
  outline: 2px solid var(--ls-panel-ink);
  outline-offset: 2px;
}
@media (hover: hover) and (pointer: fine) {
  .ls-btn:not([aria-disabled="true"]):hover {
    background: var(--ls-panel-btn-hover);
  }
  .ls-btn--alarm:not([aria-disabled="true"]):hover {
    background: var(--ls-alarm-hover);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .ls-btn:not([aria-disabled="true"]):active {
    transform: translateY(2px);
  }
}
</style>
