<script setup lang="ts">
import type { Drawing } from "../showcase";

defineProps<{ drawing: Drawing; alt: string }>();

const VISITS = [46, 70, 58, 96, 82, 118, 104];
// 1 is a dark cell. The corners are drawn on top.
const QR = ["00001010000", "00010001000", "00011100000", "11000010110", "11110110011", "01011011101", "11101001110", "01100101101", "00010110110", "00001100101", "00010011100"];
const cells = QR.flatMap((row, y) => [...row].flatMap((cell, x) => (cell === "1" ? [{ x: 54 + x * 11, y: 136 + y * 11 }] : [])));
const CORNERS = [[54, 136], [142, 136], [54, 224]] as const;
const ENVIRONMENTS = ["Development", "UAT and staging", "Production"];
const MENU = ["Start or stop services", "Follow the logs", "Run migrations", "Seed the database", "Open a Rails console"];
const PLAN = [
  { section: "News", issues: [1, 1, 0, 1] },
  { section: "Music", issues: [1, 0, 2, 1] },
  { section: "Food", issues: [0, 1, 1, 0] },
];
</script>

<template>
  <svg class="pf-drawing" viewBox="0 0 520 320" role="img" :aria-label="alt">
    <g v-if="drawing === 'short-link'">
      <rect x="20" y="24" width="480" height="60" rx="8" class="card" />
      <text x="42" y="60">your-short-link</text>
      <g class="is-button"><rect x="398" y="34" width="90" height="40" rx="8" class="accent" /><text x="443" y="59" class="on">Copy</text></g>
      <rect x="20" y="100" width="190" height="196" rx="8" class="card" />
      <rect v-for="c in cells" :key="`${c.x} ${c.y}`" :x="c.x" :y="c.y" width="11.3" height="11.3" class="ink" />
      <g v-for="[x, y] in CORNERS" :key="`${x} ${y}`">
        <rect :x="x + 3" :y="y + 3" width="27" height="27" class="frame" /><rect :x="x + 11" :y="y + 11" width="11" height="11" class="ink" />
      </g>
      <rect x="226" y="100" width="274" height="196" rx="8" class="card" />
      <text x="248" y="132">Visits</text>
      <rect v-for="(h, i) in VISITS" :key="i" :x="248 + i * 34" :y="276 - h" width="24" :height="h" rx="4" class="bar" :class="i === 5 ? 'accent' : 'fill'" />
    </g>

    <g v-else-if="drawing === 'environments'">
      <g v-for="(name, i) in ENVIRONMENTS" :key="name">
        <rect x="40" :y="26 + i * 92" width="440" height="80" rx="12" class="card" />
        <rect x="64" :y="61 + i * 92" width="22" height="17" rx="4" :class="i === 2 ? 'accent' : 'ink'" />
        <path :d="`M69 ${61 + i * 92}v-4a6 6 0 0 1 12 0v4`" class="shackle" :class="{ 'is-accent': i === 2 }" />
        <text x="106" :y="73 + i * 92">{{ name }}</text>
      </g>
      <g class="is-button"><rect x="336" y="230" width="124" height="40" rx="8" class="accent" /><text x="398" y="255" class="on">Approve</text></g>
    </g>

    <g v-else-if="drawing === 'console'" class="mono">
      <rect x="20" y="20" width="480" height="280" rx="12" class="deep" />
      <text x="44" y="56" class="dim">$ docker run gofan</text>
      <text v-for="(entry, i) in MENU" :key="entry" x="44" :y="100 + i * 32" class="light">{{ i + 1 }}  {{ entry }}</text>
      <text x="44" y="272" class="dim">Choose:</text>
      <rect x="122" y="258" width="11" height="19" class="cursor" />
    </g>

    <g v-else-if="drawing === 'booking'">
      <rect x="90" y="14" width="340" height="292" rx="14" class="card" />
      <path d="M90 28a14 14 0 0 1 14-14h312a14 14 0 0 1 14 14v98H90z" class="fill" />
      <path d="M90 126l84-74 52 44 46-34 74 64z" class="accent" /><circle cx="380" cy="48" r="14" class="card" />
      <text x="114" y="160">Choose your trip</text>
      <rect x="114" y="176" width="292" height="40" rx="8" class="fill" /><text x="130" y="201" class="small">Card number</text>
      <rect x="114" y="226" width="136" height="40" rx="8" class="fill" /><text x="130" y="251" class="small">Expires</text>
      <g class="is-button"><rect x="262" y="226" width="144" height="40" rx="8" class="accent" /><text x="334" y="251" class="on">Book and pay</text></g>
    </g>

    <g v-else>
      <text v-for="n in 4" :key="n" :x="99 + n * 92" y="42" class="small centre">Issue {{ n }}</text>
      <g v-for="(row, r) in PLAN" :key="row.section">
        <text x="28" :y="100 + r * 84">{{ row.section }}</text>
        <g v-for="(state, c) in row.issues" :key="c">
          <rect :x="150 + c * 92" :y="58 + r * 84" width="82" height="72" rx="8" :class="['empty', 'card', 'accent'][state]" />
          <g v-if="state" :class="{ 'is-on': state === 2 }">
            <rect :x="162 + c * 92" :y="74 + r * 84" width="56" height="7" rx="3" class="ink" />
            <rect :x="162 + c * 92" :y="87 + r * 84" width="40" height="7" rx="3" class="fill" />
            <circle :cx="169 + c * 92" :cy="112 + r * 84" r="7" class="fill" />
          </g>
        </g>
      </g>
    </g>
  </svg>
</template>

<style>
.pf-drawing {
  display: block;
  width: 100%;
  height: auto;
  font-family: var(--font-display);
  font-weight: 600;
}
.pf-drawing text {
  fill: var(--hw-ink);
  font-size: 17px;
}
.pf-drawing .small {
  fill: var(--hw-ink);
  font-size: 15px;
  font-weight: 500;
}
.pf-drawing .centre,
.pf-drawing .on {
  text-anchor: middle;
}
.pf-drawing .on {
  fill: var(--on-accent);
  font-size: 15px;
}
.pf-drawing .card { fill: var(--pf-card); }
.pf-drawing .accent { fill: var(--accent); }
.pf-drawing .fill { fill: var(--pf-fill); }
.pf-drawing .ink { fill: var(--hw-ink); }
.pf-drawing .is-on :is(.ink, .fill) { fill: var(--on-accent); }
.pf-drawing .frame { fill: none; stroke: var(--hw-ink); stroke-width: 6; }
.pf-drawing .empty { fill: none; stroke: var(--pf-fill); stroke-width: 2; stroke-dasharray: 5 6; }
.pf-drawing .shackle { fill: none; stroke: var(--hw-ink); stroke-width: 3; }
.pf-drawing .shackle.is-accent { stroke: var(--accent); }
.pf-drawing .mono text { font-family: var(--font-mono); font-size: 16px; font-weight: 400; white-space: pre; }
.pf-drawing .deep { fill: var(--pf-deep); }
.pf-drawing .light { fill: var(--pf-on-deep); }
.pf-drawing .dim,
.pf-drawing .cursor { fill: var(--pf-dim); }

/* Under the pointer the buttons and the bars answer a little. */
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .pf-drawing .is-button,
  .pf-drawing .bar {
    transform-box: fill-box;
    transform-origin: 50% 100%;
    transition: transform var(--pf-mid) var(--ease);
  }
  .pf-show:hover .is-button { transform: translateY(-2px); }
  .pf-show:hover .bar { transform: scaleY(1.06); }
}
</style>
