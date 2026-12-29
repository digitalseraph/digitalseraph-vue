<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from "vue";
import SectionReveal from "~/components/primitives/SectionReveal.vue";
import SectionKicker from "~/components/primitives/SectionKicker.vue";
import PauseButton from "~/components/primitives/PauseButton.vue";
import { useReveal } from "~/composables/useReveal";
import { useMotionStore } from "~/stores/motion";
import { storeToRefs } from "pinia";

const motion = useMotionStore();
const { reduced } = storeToRefs(motion);

interface Scene {
  command: string;
  results: string[];
}

const scenes: Scene[] = [
  {
    command: "grep Vue",
    results: [
      "experience/Cox/0    Led the Vue 3 migration",
      "projects/01-jump    Vue 3 · Vite · Pinia",
      "skills/Languages    TypeScript",
    ],
  },
  {
    command: "ls projects/",
    results: [
      "01-jump.md",
      "02-thrivee.md",
      "03-gofan.md",
      "04-trpz.md",
      "05-editorial.md",
    ],
  },
  {
    command: "uname -a",
    results: ["digitalseraph 1.0 (Vue 3, Nuxt 4, Cloudflare Workers)"],
  },
];

const rootRef = ref<HTMLElement | null>(null);
const { visible } = useReveal(rootRef, { once: false });

const sceneIndex = ref(0);
const typedCommand = ref("");
const visibleResultCount = ref(0);

let timers: ReturnType<typeof setTimeout>[] = [];
let running = false;
const isPaused = ref(false);

function schedule(fn: () => void, ms: number) {
  const t = setTimeout(fn, ms);
  timers.push(t);
}

function clearAllTimers() {
  for (const t of timers) clearTimeout(t);
  timers = [];
}

async function typeCommand(text: string, speed = 35): Promise<void> {
  return new Promise((resolve) => {
    let i = 0;
    const tick = () => {
      i++;
      typedCommand.value = text.slice(0, i);
      if (i < text.length) {
        schedule(tick, speed);
      } else {
        resolve();
      }
    };
    schedule(tick, speed);
  });
}

async function runScene(scene: Scene) {
  typedCommand.value = "";
  visibleResultCount.value = 0;
  await typeCommand(scene.command);
  if (!running) return;
  // Pause after command
  await new Promise<void>((resolve) => schedule(() => resolve(), 400));
  if (!running) return;
  // Fade results in
  for (let i = 0; i < scene.results.length; i++) {
    if (!running) return;
    visibleResultCount.value = i + 1;
    await new Promise<void>((resolve) => schedule(() => resolve(), 150));
  }
  // Hold
  await new Promise<void>((resolve) => schedule(() => resolve(), 1800));
}

async function loop() {
  running = true;
  while (running) {
    await runScene(scenes[sceneIndex.value]!);
    if (!running) return;
    sceneIndex.value = (sceneIndex.value + 1) % scenes.length;
  }
}

function stop() {
  running = false;
  clearAllTimers();
}

// Reduced motion: one complete scene, no loop (cycling scenes would flash).
function showStaticScene() {
  stop();
  sceneIndex.value = 0;
  typedCommand.value = scenes[0]!.command;
  visibleResultCount.value = scenes[0]!.results.length;
}

watch([visible, reduced, isPaused], ([isVisible, isReduced, isHeld]) => {
  if (isReduced) showStaticScene();
  else if (isVisible && !isHeld && !running) loop();
  else if ((!isVisible || isHeld) && running) stop();
}, { immediate: true });

onBeforeUnmount(stop);

const currentScene = computed(() => scenes[sceneIndex.value]!);
</script>

<template>
  <SectionReveal class="max-w-[1280px] mx-auto px-6 md:px-8 py-20">
    <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 mb-10">
      <div>
        <SectionKicker command="./resume" />
        <h2 class="text-display-l font-display font-semibold tracking-[-0.03em]">interactive résumé</h2>
      </div>
      <NuxtLink to="/resume" class="font-mono text-mono text-[var(--text-muted)] hover:text-[var(--accent)]">launch terminal →</NuxtLink>
    </div>

    <div ref="rootRef" class="resume-demo rounded-md border border-[var(--line)] bg-[var(--canvas-raised)] p-6 font-mono text-mono-l space-y-1.5 min-h-[220px]" :class="{ 'is-paused': isPaused }">
      <div>
        <span class="text-[var(--text-dim)]">$</span>
        <span class="ml-2 text-[var(--text)]">{{ typedCommand }}</span>
        <span class="inline-block w-[7px] h-[14px] align-[-2px] ml-1 bg-[var(--accent)] cursor-blink" aria-hidden="true" />
      </div>

      <div
        v-for="(line, i) in currentScene.results"
        :key="`${sceneIndex}-${i}`"
        :class="['pl-4 text-[var(--text-muted)] transition-opacity duration-300', i < visibleResultCount ? 'opacity-100' : 'opacity-0']"
      >{{ line }}</div>
    </div>

    <div class="mt-1 text-right"><PauseButton v-model="isPaused" what="resume demo" /></div>

    <p class="mt-2 text-[var(--text-muted)] max-w-xl">
      A real shell, not a résumé page. Command history, tab completion, file system layout, grep across my whole career. <NuxtLink to="/resume" class="text-[var(--accent)] underline underline-offset-4">open it →</NuxtLink>
    </p>
  </SectionReveal>
</template>

<style scoped>
@keyframes cursor-blink { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }
.cursor-blink { animation: cursor-blink 1.1s infinite; }
.is-paused .cursor-blink { animation: none; opacity: 1; }
@media (prefers-reduced-motion: reduce) {
  .cursor-blink { animation: none; opacity: 1; }
}
</style>
