<script setup lang="ts">
import { DEPTHS, useDepth } from "../useDepth";

const depth = useDepth();
const id = useId();
</script>

<template>
  <div class="pf-time">
    <p :id="id" class="pf-time__ask">How much time do you have?</p>
    <div class="pf-seg" role="group" :aria-labelledby="id" :style="{ '--i': depth }">
      <button v-for="(name, i) in DEPTHS" :key="name" type="button" :aria-pressed="depth === i" @click="depth = i">{{ name }}</button>
    </div>
  </div>
</template>

<style>
.pf-time {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1.5rem;
}
.pf-time__ask {
  margin: 0;
  color: var(--hw-ink);
  font-family: var(--pf-head);
  font-size: 1.25rem;
  font-weight: var(--hw-title-weight);
}
.pf-seg {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  padding: 4px;
  border-radius: calc(var(--hw-radius) + 4px);
  background: var(--pf-soft);
}
/* The thumb slides under the labels. */
.pf-seg::before {
  content: "";
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  width: calc((100% - 8px) / 3);
  border-radius: var(--hw-radius);
  background: var(--accent);
  transform: translateX(calc(var(--i) * 100%));
  transition: transform var(--pf-mid) var(--ease);
}
.pf-seg button {
  position: relative;
  min-height: 44px;
  padding: 0 1.1rem;
  border: 0;
  border-radius: var(--hw-radius);
  background: none;
  color: var(--hw-ink);
  font: inherit;
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--m-out) var(--ease);
}
.pf-seg [aria-pressed="true"] {
  color: var(--on-accent);
}
@media (hover: hover) and (pointer: fine) {
  .pf-seg button:not([aria-pressed="true"]):hover {
    color: var(--accent);
  }
}
@media (max-width: 639px) {
  .pf-seg {
    width: 100%;
  }
  .pf-seg button {
    padding: 0;
    font-size: 1rem;
  }
}
</style>
