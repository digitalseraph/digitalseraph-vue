<script setup lang="ts">
import XrPlates from "./XrPlates.vue";
import { LAYER_IDS, LAYERS, skillsOf, sortIntoLayers, type LayerId } from "../engine/layers";
import { usePlates } from "../usePlates";
import type { MarkProps } from "~/themes/hands-on/mark";

const props = defineProps<MarkProps & { missing?: LayerId }>();
const resume = useResume();
// A project shows its own stack, every other page the skills of the résumé.
const layers = computed(() => sortIntoLayers(props.stack ?? skillsOf(resume.value)));
const picked = ref<LayerId | null>(null);
const plates = usePlates(1);
const shown = computed(() => LAYER_IDS.filter((id) => id !== props.missing && layers.value[id].length));
const pick = (id: LayerId): void => void (picked.value = picked.value === id || !shown.value.includes(id) ? null : id);
</script>

<template>
  <div class="xr-mark">
    <XrPlates :plates="plates" :picked="picked" :missing="missing" @pick="pick">
      <template v-for="id in LAYER_IDS" #[id] :key="id">
        <ul class="xr-tech" role="list" aria-hidden="true">
          <li v-for="t in layers[id].slice(0, 12)" :key="t">{{ t }}</li>
        </ul>
      </template>
    </XrPlates>
    <div class="xr-mark__layers" role="group" aria-label="Layers">
      <button v-for="id in shown" :key="id" type="button" class="xr-key" :class="`xr-key--${id}`" :aria-pressed="picked === id" @click="pick(id)">
        {{ LAYERS[id].label }}
      </button>
    </div>
    <p class="xr-mark__text" role="status">{{ picked ? layers[picked].join(", ") : "" }}</p>
  </div>
</template>

<style>
.xr-mark {
  /* Turned plates reach over the edge of a phone. */
  overflow-x: clip;
}
.xr-mark .xr-view {
  --xr-w: 760px;
  --xr-h: 460px;
  --xr-gap: 120px;
  --xr-shrink: 0;
  --xr-fit: 0.47;
  height: 24rem;
}
.xr-tech {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-content: flex-start;
  height: 100%;
  margin: 0;
  padding: 26px;
  overflow: hidden;
  list-style: none;
}
.xr-tech li {
  padding: 8px 16px;
  border: 3px solid var(--xr-line);
  border-radius: 10px;
  font-size: 26px;
  font-weight: 700;
  line-height: 1.2;
}
@media (max-width: 899px) {
  .xr-mark .xr-view {
    --xr-fit: 0.36;
    height: 19rem;
  }
}
.xr-mark__layers {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}
.xr-mark__text {
  min-height: 3em;
  margin: 0.25rem 0 0;
  color: var(--hw-muted);
}
.xr-key {
  display: inline-flex;
  align-items: center;
  gap: 0.625rem;
  min-height: 44px;
  padding: 0 0.875rem;
  border: 0;
  border-radius: calc(var(--hw-radius) * 0.7);
  background: none;
  color: var(--hw-ink);
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--m-out) var(--ease);
}
.xr-key::before {
  content: "";
  width: 1.125rem;
  height: 0.75rem;
  border-radius: 0.25rem;
  background: var(--xr-swatch);
  box-shadow: 0 0 0 1px var(--hw-line);
}
.xr-key--page { --xr-swatch: var(--xr-page); }
.xr-key--components { --xr-swatch: var(--xr-components); }
.xr-key--api { --xr-swatch: var(--xr-api); }
.xr-key--data { --xr-swatch: var(--xr-data); }
.xr-key--platform { --xr-swatch: var(--xr-platform); }
.xr-key[aria-pressed="true"] {
  background: var(--hw-surface);
}
.xr-key:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
@media (hover: hover) and (pointer: fine) {
  .xr-key:hover {
    background: var(--hw-surface);
  }
}
</style>
