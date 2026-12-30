<script setup lang="ts">
import LsCanvas from "./LsCanvas.vue";
import { DRAWINGS, plainScene, type Scene } from "../engine/scenes";
import type { MarkProps } from "~/themes/hands-on/mark";

const props = defineProps<MarkProps>();

/** Pages that are about no project show one system each. */
const BY_PAGE: Partial<Record<MarkProps["page"], string>> = {
  workIndex: "01-jump", writingIndex: "05-editorial", post: "05-editorial", about: "03-gofan", contact: "04-trpz", resume: "02-thrivee",
};
const drawingOf = (work: string | undefined) => DRAWINGS.find((d) => d.work && d.work === work);
const scene = computed<Scene>(() => {
  if (props.page === "workDetail") return drawingOf(props.slug)?.scene ?? plainScene("Server");
  return (drawingOf(BY_PAGE[props.page]) ?? DRAWINGS[0]!).scene;
});
</script>

<template>
  <LsCanvas v-slot="live" :scene="scene" class="ls-mark">
    <p class="ls-mark__bar">
      <button type="button" class="m-btn m-btn--secondary" @click="live.switchOff(live.servers.flatMap((s) => s.ids))">Switch a server off</button>
      <button v-if="!live.isCalm.value" type="button" class="m-btn m-btn--secondary" @click="live.isPaused.value = !live.isPaused.value">
        {{ live.isPaused.value ? "Play" : "Pause" }}
      </button>
      <span role="status">{{ live.news.value }}</span>
    </p>
  </LsCanvas>
</template>

<style>
.ls-mark {
  --ls-height: clamp(15rem, 27vw, 21rem);
}
.ls-mark__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
  min-height: 44px;
  margin: 0.5rem 0 0;
  color: var(--hw-muted);
}
</style>
