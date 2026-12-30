<script setup lang="ts">
import { LAYER_IDS, LAYERS, type LayerId } from "../engine/layers";
import type { Plates } from "../usePlates";

const props = defineProps<{
  plates: Plates;
  /** The plate that stands out; the ones above it let it show through. */
  picked?: LayerId | null;
  missing?: LayerId;
}>();
const emit = defineEmits<{ pick: [id: LayerId] }>();
const { amount, tilt, turn, lit, isDragging } = props.plates;

const opacityOf = (index: number): number => {
  const at = props.picked ? LAYER_IDS.indexOf(props.picked) : -1;
  if (at < 0 || index === at) return 1;
  return index < at ? 0.12 : 0.5;
};

function onClickCapture(event: MouseEvent): void {
  if (!isDragging.value) return;
  event.preventDefault();
  event.stopPropagation();
}
function onPlateClick(event: MouseEvent, id: LayerId): void {
  if (amount.value > 0.5 && !(event.target as HTMLElement).closest("a, button")) emit("pick", id);
}
</script>

<template>
  <div
    class="xr-view"
    :class="{ 'is-open': amount > 0.004, 'is-dragging': isDragging }"
    :style="{ '--xr-amount': amount, '--xr-tilt': `${tilt}deg`, '--xr-turn': `${turn}deg` }"
    @pointerdown="plates.onPointerDown"
    @click.capture="onClickCapture"
    @dragstart.prevent
  >
    <div class="xr-world">
      <div
        v-for="(id, i) in LAYER_IDS"
        :key="id"
        class="xr-plate"
        :class="[`xr-plate--${id}`, { 'is-lit': lit === i, 'is-missing': missing === id }]"
        :style="{ '--xr-i': i, opacity: opacityOf(i) }"
        :aria-hidden="id !== 'page' || undefined"
        @click="onPlateClick($event, id)"
      >
        <div class="xr-plate__sheet">
          <slot v-if="missing !== id" :name="id" />
        </div>
        <span class="xr-plate__label" aria-hidden="true">{{ LAYERS[id].label }}</span>
      </div>
    </div>
  </div>
</template>

<style>
.xr-view {
  --xr-w: 1100px;
  --xr-h: 660px;
  position: relative;
  perspective: 2600px;
  perspective-origin: 50% 40%;
  touch-action: pan-y;
}
.xr-view.is-open {
  cursor: grab;
}
.xr-view.is-dragging {
  cursor: grabbing;
  user-select: none;
}
.xr-world {
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--xr-w);
  height: var(--xr-h);
  margin: calc(var(--xr-h) / -2) 0 0 calc(var(--xr-w) / -2);
  transform-style: preserve-3d;
  transform: translate(calc(var(--xr-amount) * var(--xr-shift, 0px)), 0) scale(calc(var(--xr-fit, 1) * (1 - var(--xr-amount) * var(--xr-shrink, 0.45))))
    rotateX(calc(var(--xr-amount) * var(--xr-tilt))) rotateZ(calc(var(--xr-amount) * var(--xr-turn)));
}
.xr-plate {
  position: absolute;
  inset: 0;
  visibility: hidden;
  transform-style: preserve-3d;
  transform: translateZ(calc(var(--xr-amount) * (2 - var(--xr-i)) * var(--xr-gap, 168px)));
  transition: opacity 320ms var(--ease);
}
.xr-plate--page,
.xr-view.is-open .xr-plate {
  visibility: visible;
}
.xr-plate__sheet {
  position: absolute;
  inset: 0;
  border-radius: 18px;
  background: var(--xr-sheet);
  color: var(--xr-ink);
  transform-style: preserve-3d;
}
.xr-plate__sheet::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--xr-flash);
  opacity: 0;
  pointer-events: none;
  transition: opacity 600ms var(--ease);
}
.xr-plate.is-lit .xr-plate__sheet::after {
  opacity: 0.75;
  transition-duration: 60ms;
}
.xr-plate--page { --xr-sheet: var(--xr-page); }
.xr-plate--components { --xr-sheet: var(--xr-components); }
.xr-plate--api { --xr-sheet: var(--xr-api); }
.xr-plate--data { --xr-sheet: var(--xr-data); }
.xr-plate--platform { --xr-sheet: var(--xr-platform); }
.xr-plate.is-missing .xr-plate__sheet {
  border: 6px dashed var(--hw-ink);
  background: none;
}
.xr-plate__label {
  position: absolute;
  bottom: 0;
  left: 0;
  padding: 14px 22px;
  color: var(--xr-ink);
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
  opacity: clamp(0, calc(var(--xr-amount) * 3 - 1), 1);
}
.xr-plate.is-missing .xr-plate__label {
  color: var(--hw-ink);
}
@media (prefers-reduced-motion: reduce) {
  .xr-plate,
  .xr-plate__sheet::after,
  .xr-plate.is-lit .xr-plate__sheet::after {
    transition: none;
  }
}
</style>
