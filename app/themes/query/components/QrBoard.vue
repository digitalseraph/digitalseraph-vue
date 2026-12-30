<script setup lang="ts">
import { COLUMNS_FROM, layOut, type Layout } from "../engine/layout";
import { GROUP_BY, group, jobsWith, kindsOf, MOST_USED, rowsOf, select, yearsIn, type GroupBy, type Query, type Row } from "../engine/table";

/** The height that the tiles may take without making the page longer. */
const MIN_HEIGHT = 400;

const resume = useResume();
const rows = computed(() => rowsOf(resume.value));
const kinds = computed(() => kindsOf(rows.value));
const years = computed(() => yearsIn(rows.value));

const query = ref<Query>({ since: years.value[0] ?? 0, kind: "", by: "job" });
const technology = ref<string | null>(null);
const found = computed(() => select(rows.value, query.value));
const groups = computed(() => group(found.value, query.value.by));

const EXAMPLES = computed<{ name: string; query: Query }[]>(() => {
  const first = years.value[0] ?? 0;
  const today = rows.value.find((r) => r.isCurrent)?.since ?? years.value.at(-1) ?? 0;
  const cloud = kinds.value.find((k) => /cloud/i.test(k));
  return [
    { name: "What do you use today?", query: { since: today, kind: "", by: "kind" } },
    { name: "What have you used most?", query: { since: first, kind: "", by: "technology" } },
    ...(cloud ? [{ name: "Where did you run things?", query: { since: first, kind: cloud, by: "job" as GroupBy } }] : []),
    { name: "Everything", query: { since: first, kind: "", by: "job" } },
  ];
});
const isAsked = (q: Query): boolean => q.since === query.value.since && q.kind === query.value.kind && q.by === query.value.by;
function ask(q: Query): void {
  technology.value = null;
  query.value = { ...q };
}
watch(query, () => (technology.value = null), { deep: true });

const answer = computed(() => {
  if (!technology.value) {
    const { size } = new Set(found.value.map((r) => r.technology));
    if (query.value.by === "technology" && size > MOST_USED) return `top ${MOST_USED} of ${size}`;
    return `${found.value.length} rows`;
  }
  const { length } = jobsWith(rows.value, technology.value);
  return `${technology.value}: ${length} ${length === 1 ? "job" : "jobs"}`;
});

// The tiles stand in the flow until the size of the board is known; then each gets its place.
const board = ref<HTMLElement | null>(null);
const layout = shallowRef<Layout | null>(null);
const isFalling = ref(false);
function place(): void {
  const el = board.value;
  if (!el?.clientWidth) return;
  const room = window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - 90;
  layout.value = layOut(groups.value, query.value.by, el.clientWidth, Math.max(MIN_HEIGHT, room));
}
let size: ResizeObserver | undefined;
let width = 0;
onMounted(() => {
  isFalling.value = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  place();
  requestAnimationFrame(() => requestAnimationFrame(() => (isFalling.value = false)));
  size = new ResizeObserver(([entry]) => {
    if (Math.abs(entry!.contentRect.width - width) < 1) return;
    width = entry!.contentRect.width;
    place();
  });
  size.observe(board.value!);
});
onBeforeUnmount(() => size?.disconnect());
watch(groups, place);

const isShown = (row: Row): boolean => layout.value?.tiles.has(row.id) ?? true;
function styleOf(row: Row, index: number): Record<string, string> {
  const at = layout.value?.tiles.get(row.id);
  const delay = `${(index % 40) * 6}ms`;
  if (!layout.value) return {};
  if (!at) return { transform: `translate(${(index * 97) % (board.value?.clientWidth ?? 1)}px, ${layout.value.height + 40}px)` };
  const y = isFalling.value ? -500 - ((index * 131) % 500) : at.y;
  return { transform: `translate(${at.x}px, ${y}px)`, width: `${at.width}px`, height: `${at.height}px`, lineHeight: `${at.height}px`, transitionDelay: delay };
}

/** From job to job, along every use of the technology. */
const threads = computed(() => {
  if (!technology.value || !layout.value || query.value.by !== "job" || (board.value?.clientWidth ?? 0) < COLUMNS_FROM) return [];
  const spots = found.value
    .filter((r) => r.technology === technology.value)
    .flatMap((r) => layout.value!.tiles.get(r.id) ?? [])
    .sort((a, b) => a.x - b.x);
  return spots.slice(1).map((to, i) => {
    const from = spots[i]!;
    const [x1, y1, x2, y2] = [from.x + from.width, from.y + from.height / 2, to.x, to.y + to.height / 2];
    return `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;
  });
});

// One tab stop for all tiles; the arrow keys go from tile to tile.
const focusable = computed(() => {
  if (!layout.value) return rows.value;
  // In the order in which they stand on the board.
  const byId = new Map(rows.value.map((r) => [r.id, r]));
  return [...layout.value.tiles.keys()].flatMap((id) => byId.get(id) ?? []);
});
const stop = ref<string | null>(null);
const tabStop = computed(() => (focusable.value.some((r) => r.id === stop.value) ? stop.value : focusable.value[0]?.id));
function onKey(event: KeyboardEvent, row: Row): void {
  const at = focusable.value.indexOf(row);
  const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: focusable.value.length - 1 }[event.key];
  const next = to === undefined ? undefined : focusable.value[to];
  if (!next) return;
  event.preventDefault();
  stop.value = next.id;
  void nextTick(() => board.value?.querySelector<HTMLElement>('.qr-tile[tabindex="0"]')?.focus());
}
function press(row: Row): void {
  stop.value = row.id;
  technology.value = technology.value === row.technology ? null : row.technology;
}
const kindNumber = (kind: string): number => (kinds.value.indexOf(kind) % 7) + 1;
</script>

<template>
  <div class="qr-board">
    <div class="qr-query" role="group" aria-label="Query">
      <span><b>select</b> technology <b>from</b> career</span>
      <label><b>where</b> year &gt;=
        <select v-model.number="query.since" aria-label="From year"><option v-for="y in years" :key="y" :value="y">{{ y }}</option></select>
      </label>
      <label><b>and</b> kind =
        <select v-model="query.kind" aria-label="Kind"><option value="">any</option><option v-for="k in kinds" :key="k" :value="k">{{ k }}</option></select>
      </label>
      <label><b>group by</b>
        <select v-model="query.by" aria-label="Group by"><option v-for="g in GROUP_BY" :key="g" :value="g">{{ g }}</option></select>
      </label>
      <output class="qr-query__answer">{{ answer }}</output>
    </div>

    <div class="qr-examples" role="group" aria-label="Ready-made queries">
      <button v-for="e in EXAMPLES" :key="e.name" type="button" :aria-pressed="isAsked(e.query)" @click="ask(e.query)">{{ e.name }}</button>
    </div>

    <div ref="board" class="qr-tiles" :class="{ 'is-placed': layout, 'is-falling': isFalling }" :style="layout ? { height: `${layout.height}px` } : {}" role="group" aria-label="Technologies by job">
      <TransitionGroup v-if="layout" name="qr-label">
        <p v-for="l in layout.labels" :key="l.key" class="qr-label" :style="{ transform: `translate(${l.x}px, ${l.y}px)`, width: `${l.width}px` }">
          {{ l.name }}<small>{{ l.note }}</small>
        </p>
      </TransitionGroup>
      <button
        v-for="(row, i) in rows"
        :key="row.id"
        type="button"
        class="qr-tile"
        :class="[`qr-kind--${kindNumber(row.kind)}`, { 'is-out': !isShown(row), 'is-faint': technology && technology !== row.technology, 'is-picked': technology === row.technology }]"
        :style="styleOf(row, i)"
        :tabindex="row.id === tabStop ? 0 : -1"
        :aria-label="`${row.technology}, ${row.job}, ${row.years}`"
        :aria-pressed="technology === row.technology"
        :aria-hidden="!isShown(row) || undefined"
        @click="press(row)"
        @keydown="onKey($event, row)"
      >{{ query.by === "technology" ? row.since : row.technology }}</button>
      <svg class="qr-threads" aria-hidden="true"><path v-for="d in threads" :key="d" :d="d" pathLength="1" /></svg>
    </div>

    <ul class="qr-legend" role="list" aria-label="Kinds">
      <li v-for="k in kinds" :key="k" :class="`qr-kind--${kindNumber(k)}`">{{ k }}</li>
    </ul>
  </div>
</template>

<style>
.qr-query {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem 0.875rem;
  padding: 0.875rem 1.25rem;
  border-radius: var(--hw-radius);
  background: var(--qr-panel);
  color: var(--qr-panel-ink);
  font-family: var(--font-mono);
  font-size: clamp(0.9375rem, 1.2vw, 1.0625rem);
  /* Or >= becomes one sign. */
  font-variant-ligatures: none;
}
.qr-query b {
  color: var(--qr-word);
  font-weight: 400;
}
.qr-query label {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.625rem;
}
.qr-query select {
  max-width: 100%;
  min-height: 44px;
  padding: 0 0.75rem;
  border: 0;
  border-radius: 0.5rem;
  background: var(--qr-field);
  color: var(--qr-on-field);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
/* As wide as its longest option, it would push the answer to a second line. */
@media (min-width: 900px) {
  .qr-query select {
    max-width: 9.5rem;
    text-overflow: ellipsis;
  }
}
.qr-query__answer {
  margin-left: auto;
  font-weight: 700;
}
.qr-examples {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  margin: 0.625rem 0 1rem;
}
.qr-examples button {
  min-height: 44px;
  padding: 0 0.875rem;
  border: 1.5px solid var(--hw-line);
  border-radius: 0.5rem;
  background: none;
  color: var(--hw-ink);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition: background-color var(--m-out) var(--ease);
}
.qr-examples button[aria-pressed="true"] {
  border-color: var(--qr-panel);
  background: var(--qr-panel);
  color: var(--qr-panel-ink);
}
.qr-tiles {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 25rem;
}
.qr-tiles.is-placed {
  display: block;
}
.qr-tile {
  height: 30px;
  overflow: hidden;
  padding: 0 9px;
  border: 0;
  border-radius: 7px;
  background: var(--qr-kind);
  color: var(--qr-on-kind);
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.is-placed .qr-tile {
  position: absolute;
  top: 0;
  left: 0;
}
.qr-tile.is-out {
  visibility: hidden;
  opacity: 0;
}
.qr-tile.is-faint {
  opacity: 0.18;
}
.qr-tile.is-picked {
  z-index: 2;
  box-shadow: 0 0 0 3px var(--hw-ink);
}
.qr-tile:focus-visible,
.qr-query select:focus-visible,
.qr-examples button:focus-visible {
  z-index: 3;
  outline: 3px solid var(--qr-focus);
  outline-offset: 2px;
}
.qr-label {
  position: absolute;
  top: 0;
  left: 0;
  margin: 0;
  padding-right: 6px;
  font-weight: 700;
  line-height: 1.12;
}
.qr-label small {
  display: block;
  color: var(--hw-muted);
  font-size: 0.875rem;
  font-weight: 400;
}
.qr-threads {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}
.qr-threads path {
  fill: none;
  stroke: var(--hw-ink);
  stroke-width: 2.5;
  stroke-dasharray: 1;
}
.qr-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1.25rem;
  margin: 1rem 0 0;
  padding: 0;
  font-weight: 600;
  list-style: none;
}
.qr-legend li::before {
  content: "";
  display: inline-block;
  width: 1.125rem;
  height: 0.875rem;
  margin-right: 0.5rem;
  border-radius: 0.25rem;
  background: var(--qr-kind);
  vertical-align: -1px;
}
.qr-kind--1 { --qr-kind: var(--qr-kind-1); }
.qr-kind--2 { --qr-kind: var(--qr-kind-2); }
.qr-kind--3 { --qr-kind: var(--qr-kind-3); }
.qr-kind--4 { --qr-kind: var(--qr-kind-4); }
.qr-kind--5 { --qr-kind: var(--qr-kind-5); }
.qr-kind--6 { --qr-kind: var(--qr-kind-6); }
.qr-kind--7 { --qr-kind: var(--qr-kind-7); }
@media (hover: hover) and (pointer: fine) {
  .qr-tile:hover {
    z-index: 2;
    box-shadow: 0 0 0 3px var(--hw-ink);
  }
  .qr-examples button:not([aria-pressed="true"]):hover {
    background: var(--hw-surface);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .is-placed:not(.is-falling) .qr-tile {
    transition: transform 850ms cubic-bezier(0.22, 1, 0.36, 1), width 600ms cubic-bezier(0.22, 1, 0.36, 1), opacity 350ms, visibility 350ms;
  }
  .qr-label {
    transition: transform 700ms cubic-bezier(0.22, 1, 0.36, 1), opacity 350ms;
  }
  .qr-label-enter-from,
  .qr-label-leave-to {
    opacity: 0;
  }
  .qr-threads path {
    animation: qr-thread 700ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
  }
}
@keyframes qr-thread {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}
</style>
