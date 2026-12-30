<script setup lang="ts">
import HwHomeSections from "~/themes/hands-on/components/HwHomeSections.vue";
import XrPlates from "../components/XrPlates.vue";
import { LAYER_IDS, LAYERS, skillsOf, sortIntoLayers, type LayerId } from "../engine/layers";
import { usePlates } from "../usePlates";

const OPENS_AFTER_MS = 1400;
const REQUEST_STEP_MS = 280;

const { enter } = useEntrance("x-ray");
const resume = useResume();
const { projects } = useContentIndex();
const plates = usePlates();
const { amount, lit, isCalm, pullTo } = plates;

const skills = computed(() => sortIntoLayers(skillsOf(resume.value)));
const picked = ref<LayerId | null>(null);
const isOpen = computed(() => amount.value > 0.5);
const percent = computed({
  get: () => Math.round(amount.value * 100),
  set: (value) => {
    plates.stop();
    amount.value = value / 100;
  },
});
const PARTS = ["<NavBar/>", "<Hero/>", "<Button/>", "useProjects()", "<Card/>", "<Card/>", "<Card/>", "<Card/>"];
const answer = computed(() => projects.value.slice(0, 6).map((p) => `  { "title": ${JSON.stringify(p.title)}, "year": ${p.year} }`).join(",\n"));

const timers: ReturnType<typeof setTimeout>[] = [];
const later = (ms: number, run: () => void): void => void timers.push(setTimeout(run, ms));

function pick(id: LayerId): void {
  picked.value = picked.value === id ? null : id;
  if (!isOpen.value) pullTo(1);
}

/** A request goes down to the platform and comes back: every plate lights up on its way. */
const isSending = ref(false);
function sendRequest(): void {
  if (isSending.value) return;
  isSending.value = true;
  picked.value = null;
  const wait = isOpen.value ? 0 : isCalm.value ? 50 : 1300;
  if (!isOpen.value) pullTo(1, 1200);
  const way = [0, 1, 2, 3, 4, 3, 2, 1, 0];
  way.forEach((plate, i) => later(wait + i * REQUEST_STEP_MS, () => (lit.value = plate)));
  later(wait + way.length * REQUEST_STEP_MS, () => {
    lit.value = null;
    isSending.value = false;
  });
}

const stage = ref<HTMLElement | null>(null);
let size: ResizeObserver | undefined;
/** As in the styles: here the layers stand below the stack, always in view. */
const isNarrow = ref(false);
const fit = ref({ scale: 1, shift: 0 });
function measure(): void {
  const el = stage.value;
  if (!el) return;
  isNarrow.value = window.matchMedia("(max-width: 899px)").matches;
  const [w, h] = isNarrow.value ? [560, 700] : [1100, 660];
  fit.value = { scale: Math.min(el.clientWidth / w, el.clientHeight / h, 1.35) * (isNarrow.value ? 0.98 : 0.94), shift: isNarrow.value ? 0 : el.clientWidth * 0.14 };
}
onMounted(() => {
  measure();
  size = new ResizeObserver(measure);
  size.observe(stage.value!);
  if (enter.value && !isCalm.value) later(OPENS_AFTER_MS, () => amount.value === 0 && pullTo(1, 2000));
});
onBeforeUnmount(() => {
  size?.disconnect();
  timers.forEach(clearTimeout);
});
</script>

<template>
  <div>
    <section class="xr-home" aria-label="Introduction">
      <div ref="stage" class="xr-home__stage" :style="{ '--xr-fit': fit.scale, '--xr-shift': `${fit.shift}px` }">
        <XrPlates :plates="plates" :picked="picked" @pick="pick">
          <template #page>
            <div class="xr-page">
              <p class="xr-page__bar" aria-hidden="true"><b>digitalseraph.com</b><span>Work</span><span>Résumé</span><span>Contact</span></p>
              <div class="xr-page__main">
                <h1 class="xr-page__name">{{ resume?.header.name ?? "David Miller" }}</h1>
                <p class="xr-page__lead">{{ resume ? `${resume.header.title}. ` : "" }}I build the page you see and every layer under it. Pull one apart.</p>
              </div>
              <ul class="xr-page__cards" role="list">
                <li v-for="p in projects.slice(0, 5)" :key="p.slug">
                  <NuxtLink :to="`/work/${p.slug}`" class="xr-page__card">{{ p.title }}<small>{{ p.year }}</small></NuxtLink>
                </li>
              </ul>
            </div>
          </template>
          <template #components>
            <div class="xr-parts"><span v-for="(part, i) in PARTS" :key="i">{{ part }}</span></div>
          </template>
          <template #api>
            <pre class="xr-code">GET /api/projects

[
{{ answer }}
]</pre>
          </template>
          <template #data>
            <table class="xr-table">
              <tbody>
                <tr><td>project</td><td>role</td><td>year</td></tr>
                <tr v-for="p in projects.slice(0, 5)" :key="p.slug"><td>{{ p.title }}</td><td>{{ p.role }}</td><td>{{ p.year }}</td></tr>
              </tbody>
            </table>
          </template>
          <template #platform>
            <div class="xr-machines"><span v-for="t in skills.platform.slice(0, 8)" :key="t">{{ t }}</span></div>
          </template>
        </XrPlates>
      </div>

      <div class="xr-home__side" :class="{ 'is-shown': isOpen }" :inert="!isOpen && !isNarrow">
        <div role="status">
          <h2 class="xr-home__title">{{ picked ? LAYERS[picked].label : "Five layers, one engineer" }}</h2>
          <p class="xr-home__text">{{ picked ? LAYERS[picked].text : "Drag to turn it, or pick a layer." }}</p>
          <p v-if="picked" class="xr-home__skills">{{ skills[picked].join(", ") }}</p>
        </div>
        <div class="xr-home__layers" role="group" aria-label="Layers">
          <button v-for="id in LAYER_IDS" :key="id" type="button" class="xr-key" :class="`xr-key--${id}`" :aria-pressed="picked === id" @click="pick(id)">
            {{ LAYERS[id].label }}
          </button>
        </div>
      </div>

      <div class="xr-home__bar">
        <label class="xr-home__pull">Pull apart <input v-model.number="percent" type="range" min="0" max="100"></label>
        <button type="button" class="m-btn m-btn--primary" :aria-disabled="isSending" @click="sendRequest">Send a request through</button>
        <div class="xr-home__turn" role="group" aria-label="Turn the stack">
          <button type="button" class="m-btn m-btn--secondary" aria-label="Turn left" :disabled="!isOpen" @click="plates.turnBy(-12, 0)">←</button>
          <button type="button" class="m-btn m-btn--secondary" aria-label="Turn right" :disabled="!isOpen" @click="plates.turnBy(12, 0)">→</button>
          <button type="button" class="m-btn m-btn--secondary" aria-label="Tilt up" :disabled="!isOpen" @click="plates.turnBy(0, 8)">↑</button>
          <button type="button" class="m-btn m-btn--secondary" aria-label="Tilt down" :disabled="!isOpen" @click="plates.turnBy(0, -8)">↓</button>
        </div>
      </div>
    </section>
    <HwHomeSections />
  </div>
</template>

<style>
.xr-home {
  position: relative;
  display: grid;
  grid-template-rows: 1fr auto;
  height: max(38rem, calc(100svh - 4.5rem));
  overflow: clip;
}
.xr-home__stage {
  position: relative;
  min-height: 0;
}
.xr-home__stage .xr-view {
  position: absolute;
  inset: 0;
}
/* The page itself needs no name on it. */
.xr-home .xr-plate--page .xr-plate__label {
  display: none;
}
.xr-page {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: 18px;
  padding: 34px 44px;
  transform-style: preserve-3d;
}
.xr-page > *,
.xr-page__card {
  transform: translateZ(calc(var(--xr-amount) * var(--xr-lift, 20px)));
}
.xr-page__bar {
  display: flex;
  gap: 10px;
  align-items: center;
  margin: 0;
  padding: 10px 16px;
  border-radius: 12px;
  background: var(--xr-tint);
  font-size: 18px;
}
.xr-page__bar b {
  margin-right: auto;
}
.xr-page__bar span {
  padding: 9px 14px;
  border-radius: 8px;
  background: var(--xr-page);
  font-weight: 600;
}
.xr-page__main {
  --xr-lift: 60px;
  align-self: center;
}
.xr-page__name {
  width: fit-content;
  margin: 0;
  font-size: 128px;
  font-weight: 700;
  letter-spacing: -0.06em;
  line-height: 0.9;
}
.xr-page__lead {
  max-width: 38rem;
  margin: 18px 0 0;
  font-size: 23px;
  line-height: 1.35;
}
.xr-page__cards {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
  transform-style: preserve-3d;
}
.xr-page__cards li {
  display: grid;
  transform-style: preserve-3d;
}
.xr-page__card {
  --xr-lift: 34px;
  min-height: 98px;
  padding: 16px;
  border-radius: 12px;
  background: var(--xr-card);
  color: var(--xr-on-card);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.15;
  text-decoration: none;
  transition: background-color var(--m-out) var(--ease);
}
.xr-page__card small {
  display: block;
  margin-top: 4px;
  font-size: 16px;
  font-weight: 400;
}
.xr-page__card:focus-visible {
  outline: 3px solid var(--xr-ink);
  outline-offset: 3px;
}
.xr-parts,
.xr-machines {
  display: grid;
  grid-template: repeat(3, 1fr) / repeat(4, 1fr);
  gap: 14px;
  height: 100%;
  padding: 30px;
  font-family: var(--font-mono);
  font-size: 20px;
  font-weight: 700;
}
.xr-parts span {
  padding: 14px;
  border: 3px solid var(--xr-line);
  border-radius: 12px;
}
.xr-parts span:first-child {
  grid-column: 1 / -1;
}
.xr-parts span:nth-child(2) {
  grid-column: span 2;
}
.xr-machines {
  grid-template: repeat(2, 1fr) / repeat(4, 1fr);
  gap: 22px;
  padding: 40px 40px 90px;
}
.xr-machines span {
  display: grid;
  place-content: center;
  padding: 0 8px;
  border-radius: 14px;
  background: var(--xr-machine);
  color: var(--xr-on-machine);
  text-align: center;
}
.xr-code {
  height: 100%;
  margin: 0;
  overflow: hidden;
  padding: 40px;
  font-family: var(--font-mono);
  font-size: 21px;
  font-weight: 700;
  line-height: 1.7;
}
.xr-table {
  width: calc(100% - 60px);
  margin: 40px 30px;
  border-collapse: collapse;
  font-family: var(--font-mono);
  font-size: 20px;
  font-weight: 700;
}
.xr-table td {
  padding: 13px 16px;
  border: 3px solid var(--xr-line);
}
.xr-home__side {
  position: absolute;
  top: clamp(1rem, 3vw, 2.25rem);
  bottom: 6.5rem;
  left: max(1.5rem, calc((100vw - 90rem) / 2 + 2rem));
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  width: min(24rem, calc(100vw - 3rem));
  opacity: 0;
  pointer-events: none;
  transition: opacity 400ms var(--ease);
}
.xr-home__side.is-shown {
  opacity: 1;
}
.xr-home__side.is-shown .xr-key {
  pointer-events: auto;
}
.xr-home__title {
  margin: 0;
  font-size: clamp(2.25rem, 4.2vw, 3.75rem);
  font-weight: 700;
  letter-spacing: -0.05em;
  line-height: 0.95;
}
.xr-home__text,
.xr-home__skills {
  margin: 0.75rem 0 0;
  line-height: 1.4;
}
.xr-home__skills {
  color: var(--hw-muted);
}
.xr-home__layers {
  display: grid;
  justify-items: start;
}
.xr-home__bar {
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  max-width: 90rem;
  margin-inline: auto;
  padding: 0.75rem 2rem 1.25rem;
}
.xr-home__pull {
  display: flex;
  flex: 1 1 18rem;
  align-items: center;
  gap: 1rem;
  max-width: 34rem;
  min-height: 48px;
  padding: 0 1.25rem;
  border-radius: var(--hw-radius);
  background: var(--hw-surface);
  font-weight: 700;
}
.xr-home__pull input {
  flex: 1;
  min-width: 4rem;
  height: 44px;
  accent-color: var(--accent);
}
.xr-home__turn {
  display: flex;
  gap: 0.375rem;
}
@media (hover: hover) and (pointer: fine) {
  .xr-page__card:hover {
    background: var(--xr-ink);
  }
}
@media (max-width: 899px) {
  .xr-home {
    height: auto;
    grid-template-rows: auto auto auto;
  }
  .xr-home__stage {
    height: min(36rem, 128vw);
  }
  .xr-home__stage .xr-view {
    --xr-w: 560px;
    --xr-h: 700px;
    --xr-shrink: 0.36;
    --xr-gap: 130px;
  }
  .xr-page {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
    padding: 24px 28px;
  }
  .xr-page__bar span {
    display: none;
  }
  .xr-page__name {
    font-size: 96px;
  }
  .xr-page__lead {
    max-width: none;
    margin-top: 12px;
    font-size: 25px;
  }
  .xr-page__cards {
    grid-template-columns: 1fr 1fr;
  }
  .xr-page__cards li:first-child {
    grid-column: 1 / -1;
  }
  .xr-page__card {
    min-height: 0;
    padding: 12px 16px;
    font-size: 22px;
  }
  .xr-page__card small {
    font-size: 20px;
  }
  .xr-parts,
  .xr-machines {
    grid-template: none / 1fr 1fr;
  }
  .xr-code {
    padding: 28px;
    font-size: 18px;
    white-space: pre-wrap;
  }
  .xr-home__side {
    position: static;
    gap: 0.75rem;
    width: auto;
    padding: 0 1.5rem;
    opacity: 1;
    pointer-events: auto;
  }
  .xr-home__layers {
    display: flex;
    flex-wrap: wrap;
  }
  .xr-home__bar {
    padding-inline: 1.5rem;
  }
  .xr-home__bar .m-btn--primary {
    flex: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .xr-home__side {
    transition: none;
  }
}
</style>
