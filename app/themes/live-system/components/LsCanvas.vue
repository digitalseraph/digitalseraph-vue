<script setup lang="ts">
import { useLiveScene } from "../useLiveScene";
import type { Scene } from "../engine/scenes";

const props = defineProps<{ scene: Scene }>();
const canvas = ref<HTMLCanvasElement | null>(null);
const live = useLiveScene(canvas, () => props.scene);
const isPointing = ref(false);

/** One button for each server or group of servers: what the canvas does for a mouse, for everybody. */
const servers = computed(() => {
  const all = props.scene.nodes.filter((n) => n.kind === "server" && !n.gone);
  const names = [...new Set(all.map((n) => n.group ?? n.id))];
  return names.map((name) => {
    const members = all.filter((n) => (n.group ?? n.id) === name);
    return { name, label: members.find((n) => n.label)?.label ?? name, ids: members.map((n) => n.id) };
  });
});
const nextOf = (ids: string[]): string | undefined => ids.find((id) => !live.off.value.includes(id));
function switchOff(ids: string[]): void {
  const id = nextOf(ids);
  if (id) live.switchOff(id);
}
defineExpose({ switchOff });
</script>

<template>
  <div class="ls-canvas">
    <canvas
      ref="canvas"
      aria-hidden="true"
      :class="{ 'is-pointing': isPointing }"
      @click="live.pressAt"
      @mousemove="isPointing = live.hasServerAt($event)"
    />
    <slot v-bind="live" :servers="servers" :switch-off="switchOff" :next-of="nextOf" />
  </div>
</template>

<style>
.ls-canvas canvas {
  display: block;
  width: 100%;
  height: var(--ls-height, 100%);
  font-family: var(--font-display);
}
.ls-canvas canvas.is-pointing {
  cursor: pointer;
}
</style>
